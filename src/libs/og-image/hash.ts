import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseAllDocuments } from 'yaml';
import type { PostIdentity } from '../post/identity';

/** OG画像のR2キー接頭辞。記事slugがこれと衝突すると名前空間が重なる */
export const OG_OUTPUT_DIR_NAME = 'og';

/**
 * OG画像の描画結果を左右する実装ファイル。
 * 手動のバージョン番号だと更新漏れに気付けない (R2オブジェクトはイミュータブルなため、
 * hashが変わらなければ古い描画が永久に配信され続ける) ので、内容そのものをhashの入力にする。
 * generate.ts はSSRルート専用で段階4で削除されるため対象に含めない。
 */
export const RENDERER_SOURCE_FILES = [
  'src/site-constants.ts',
  'src/libs/og-image/image.tsx',
  'src/libs/og-image/constants.ts',
  'src/libs/og-image/avatar.png',
  'src/libs/og-image/font-loader.ts',
  // CI生成の描画経路。ここも描画結果を左右する
  'tools/og-image-sync/render.ts',
  'tools/og-image-sync/fonts.ts',
] as const;

/**
 * 描画結果を左右する依存。バージョンが変わるとグリフ配置や分節が変わりうるため指紋の入力に含める。
 * package.json の宣言は caret レンジ (例: satori の `^0.28.0`) を含み、lockfileだけが更新された
 * ケースを取りこぼす。node_modules の実バージョンも環境ごとにずれうるため、
 * リポジトリにコミットされた lockfile の解決済みバージョンを唯一の出所とする。
 *
 * 解決済みバージョンに加えて lockfile の snapshot (その依存が直接引き込む依存の一覧) も入力にする。
 * satori のレイアウトエンジンや字形整形は yoga-layout / @shuding/opentype.js / linebreak が担っており、
 * satori 自身のバージョンが動かないまま推移的依存だけが更新されると描画が変わるため。
 *
 * 捕捉できるのは1階層下までで、推移的閉包ではない。例えば @shuding/opentype.js が引き込む fflate の
 * 更新は指紋に現れない。lockfile 全体をハッシュすれば取りこぼしはなくなるが、無関係な依存更新のたびに
 * 全記事が再生成されるので採らない。
 */
export const RENDERER_DEPENDENCIES = ['satori', '@resvg/resvg-js', 'budoux', 'date-fns', '@date-fns/tz'] as const;

const LOCKFILE = 'pnpm-lock.yaml';

/**
 * 指紋が捕捉できない変更が一つある。font-loader.ts は生成のたびにGoogle Fonts へ
 * フォントを取りに行くため、Google側でグリフやhintingが更新されても指紋は変わらない。
 * 描画が変わったのに再生成されない状況になったら、RENDERER_SOURCE_FILES のいずれかを
 * 編集すれば全記事の再生成を強制できる。
 */

/** 既存の画像ファイル (`<name>.<hash>.<ext>`) と桁数を揃える */
const HASH_LENGTH = 16;

/** ビルド時専用であることを呼び出し側に伝えるためのエラー */
function rendererInputError(path: string, cause: unknown): Error {
  return new Error(
    `OG画像の指紋を算出できない: ${path} を読めなかった。この関数はリポジトリのソースを参照するためビルド時にのみ使える`,
    { cause },
  );
}

function readRendererInput(path: string): Buffer {
  try {
    return readFileSync(path);
  } catch (cause) {
    throw rendererInputError(path, cause);
  }
}

type LockfileEntry = { version: string; snapshot: string };

/**
 * lockfile から描画に関わる依存の解決済みバージョンと推移的依存の集合を読む。
 * 読めなかった場合に空文字へフォールバックすると依存の更新を検知できなくなり、
 * 古い描画が永久に配信され続けるため、必ず失敗させる。
 */
function readLockfileEntries(raw: string, lockfilePath: string): Record<string, LockfileEntry> {
  const documents = parseAllDocuments(raw);
  documents.forEach((document, index) => {
    const [error] = document.errors;
    if (error) {
      throw new Error(`${lockfilePath} の document ${index + 1} をパースできなかった: ${error.message}`, {
        cause: error,
      });
    }
  });
  // pnpm の boot document は先頭、プロジェクトの依存グラフは常に最後の document にある。
  const lockfile = documents.at(-1)?.toJS() as
    | {
        importers?: Record<string, { [section: string]: Record<string, { version?: string }> | undefined }>;
        snapshots?: Record<string, unknown>;
      }
    | undefined;
  const importer = lockfile?.importers?.['.'];
  if (!lockfile || !importer) {
    throw new Error(`${lockfilePath} から importers['.'] を読めなかった。lockfileの形式が変わった可能性がある`);
  }

  // 生成はビルド時にしか走らないため、依存がどのセクションで宣言されていても等しく扱う
  const declared: Record<string, { version?: string }> = {
    ...importer.dependencies,
    ...importer.devDependencies,
    ...importer.optionalDependencies,
  };

  const entries: Record<string, LockfileEntry> = {};
  for (const name of RENDERER_DEPENDENCIES) {
    const version = declared[name]?.version;
    if (!version) {
      throw new Error(`${lockfilePath} に ${name} の解決済みバージョンがない。指紋が依存の更新を検知できなくなる`);
    }
    const snapshotKey = `${name}@${version}`;
    const snapshot = lockfile.snapshots?.[snapshotKey];
    if (snapshot === undefined) {
      throw new Error(
        `${lockfilePath} に snapshots['${snapshotKey}'] がない。指紋が推移的依存の更新を検知できなくなる`,
      );
    }
    entries[name] = { version, snapshot: JSON.stringify(snapshot) };
  }
  return entries;
}

/**
 * lockfile のパース結果だけを覚えておく。264KBのYAMLを記事数だけパースし直すと遅いが、
 * 指紋そのものを覚えると実装ファイルの編集を取りこぼすため、キャッシュはここに限る。
 *
 * キーは内容そのもののハッシュにする。バージョンだけの書き換え (`1.0.0` → `1.0.1`) は
 * バイト長が変わらないため、mtimeとサイズによる判定では粗いmtime粒度の環境で取りこぼしうる。
 */
let lockfileCache: { path: string; key: string; entries: Record<string, LockfileEntry> } | null = null;

function loadLockfileEntries(lockfilePath: string): Record<string, LockfileEntry> {
  const raw = readRendererInput(lockfilePath);
  const key = createHash('sha256').update(raw).digest('hex');
  if (lockfileCache?.path === lockfilePath && lockfileCache.key === key) {
    return lockfileCache.entries;
  }
  const entries = readLockfileEntries(raw.toString('utf8'), lockfilePath);
  lockfileCache = { path: lockfilePath, key, entries };
  return entries;
}

/**
 * レンダラ実装の指紋。実装を変更すると全記事のhashが変わり、CIが全件を再生成する。
 * 実装ファイルは毎回読み直す。devサーバーのような長寿命プロセスで編集を取りこぼさないためで、
 * 対象は計100KB強なので記事数だけ繰り返しても実測で200ms未満に収まる。
 */
export function computeRendererFingerprint(rootDir: string = process.cwd()): string {
  const hash = createHash('sha256');
  for (const relativePath of RENDERER_SOURCE_FILES) {
    hash
      .update(relativePath)
      .update('\0')
      .update(readRendererInput(join(rootDir, relativePath)));
  }

  const entries = loadLockfileEntries(join(rootDir, LOCKFILE));
  for (const name of RENDERER_DEPENDENCIES) {
    const entry = entries[name];
    hash.update(name).update('\0').update(entry.version).update('\0').update(entry.snapshot);
  }

  return hash.digest('hex').slice(0, HASH_LENGTH);
}

/** slug がOG画像のR2キーに使えないことを表す。記事の不備として扱うかは呼び出し側が決める */
export class OgImageSlugError extends Error {}

/**
 * ビルドとCIが同じ値を導出しなければ og:image が存在しないR2オブジェクトを指すため、名前はこの関数だけで導出する。
 * いまはCIだけが呼ぶ。記事ページが事前生成の画像を参照するときも、この関数で名前を得る。
 * objectKey はR2のキーそのもの、urlPath はそれをURLに使える形にしたもの。配信URLは IMAGE_CDN_BASE_URL に urlPath を連ねて作る。
 */
export function getOgImageIdentity(
  { filePath, slug, locale }: PostIdentity & { filePath: string },
  rootDir: string = process.cwd(),
): { fileName: string; objectKey: string; urlPath: string } {
  if (slug.includes('/') || slug.includes('\\') || slug.includes('..')) {
    throw new OgImageSlugError(`slug "${slug}" はファイル名に使えない`);
  }
  if (slug === OG_OUTPUT_DIR_NAME) {
    throw new OgImageSlugError(`slug "${slug}" はOG画像のR2キー接頭辞と衝突する`);
  }
  // タイトルだけの編集も検知できるよう、frontmatter を含むファイル全体を読む。
  const bytes = readFileSync(filePath);
  const hash = createHash('sha256')
    .update(`${computeRendererFingerprint(rootDir)}\0`)
    .update(bytes)
    .digest('hex')
    .slice(0, HASH_LENGTH);
  const fileName = `${slug}.${locale}.${hash}.png`;
  return {
    fileName,
    objectKey: `${OG_OUTPUT_DIR_NAME}/${fileName}`,
    urlPath: `${OG_OUTPUT_DIR_NAME}/${encodeURIComponent(fileName)}`,
  };
}
