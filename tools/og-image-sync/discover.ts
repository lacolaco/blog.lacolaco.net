import { lstatSync, realpathSync, statSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { buildOgImageFileName, computeOgImageHashFromFile } from '../../src/libs/og-image/hash.ts';

import {
  NotAPostError,
  PostValidationError,
  postTrees,
  validatePostFile,
  readPostFileLenient,
  walkPostTree,
  type PostRecord,
} from '../post-file-reader/index.ts';

export const CONTENT_DIR = 'content';

/** OG画像のR2キー接頭辞。記事slugがこれと衝突すると名前空間が重なる */
export const OG_OUTPUT_DIR_NAME = 'og';

export interface OgImageTarget {
  filePath: string;
  slug: string;
  locale: PostRecord['locale'];
  title: string;
  publishedDate: Date;
  /** R2上のオブジェクト名 */
  fileName: string;
}

function buildTarget(filePath: string, rootDir: string, post: PostRecord): OgImageTarget {
  const { slug, locale, title, createdTime } = post;
  if (slug.includes('/') || slug.includes('\\') || slug.includes('..')) {
    throw new PostValidationError(`${filePath} の slug "${slug}" はファイル名に使えない`);
  }
  if (slug === OG_OUTPUT_DIR_NAME) {
    throw new PostValidationError(`${filePath} の slug "${slug}" はOG画像のR2キー接頭辞と衝突する`);
  }
  const hash = computeOgImageHashFromFile(filePath, rootDir);
  return {
    filePath,
    slug,
    locale,
    title,
    publishedDate: createdTime,
    fileName: buildOgImageFileName(slug, locale, hash),
  };
}

/** rootDir 基準で絶対パスにする。基準を取り違えると範囲判定が丸ごとずれる */
function toAbsolutePath(path: string, rootDir: string = process.cwd()): string {
  return resolve(isAbsolute(path) ? path : join(rootDir, path));
}

/**
 * 実体のパスに揃える。
 *
 * 呼び出し側は別リポジトリから絶対パスを渡すため、symlink を経た形になりうる
 * (macOS の /var → /private/var など)。文字列のまま比べると同じ場所を別物と判定する。
 */
function toRealPath(path: string, rootDir: string = process.cwd()): string {
  const absolute = toAbsolutePath(path, rootDir);
  // 末端は解決しない。記事そのものが symlink の場合に、実体の置き場所で範囲を判定すると
  // notion 配下の記事が範囲外に見えて黙って落ちる。目的は /var → /private/var のような
  // 途中経路の差を吸収することなので、親だけを解決すれば足りる
  return join(resolveBestEffort(dirname(absolute)), basename(absolute));
}

/** ディレクトリの基準。末端まで解決する。ファイルと違い symlink 自体が対象ではない */
function toRealDir(path: string): string {
  return resolveBestEffort(path);
}

/** 実体をそのまま解決する。存在しなければ null */
function resolveExact(path: string): string | null {
  try {
    return realpathSync.native(path);
  } catch {
    return null;
  }
}

/**
 * 実在する祖先まで遡って解決し、残りは字句のまま繋ぐ。
 *
 * 不在のパスも渡る (削除された記事など)。権限エラーなども同じく遡る。ここで投げると
 * 1件の失敗で無関係な記事の生成まで止まる。
 */
function resolveBestEffort(path: string): string {
  const absolute = resolve(path);
  const tail: string[] = [];
  let current = absolute;
  for (;;) {
    const resolved = resolveExact(current);
    if (resolved !== null) {
      return join(resolved, ...tail.slice().reverse());
    }
    const parent = dirname(current);
    if (parent === current) {
      return absolute;
    }
    tail.push(basename(current));
    current = parent;
  }
}

/**
 * パスの状態。投げない。不在と「あるが読めない」を呼び出し側で分けるため。
 *
 * 読めないだけの記事を「削除された」と分類すると、sync の出力ならその記事が
 * OG画像を持たないまま公開される。一方で手書きツリーは1件の不備で全体を止めない。
 * 扱いを変えるのは呼び出し側なので、ここでは区別だけを作る
 * (ここで警告すると、同じパスを見るたびに同じ行が出る)。
 */
type EntryState = 'exists' | 'absent' | 'unreadable';

/** 状態と、そう判断した理由。理由を後から取り直すと、その間に状況が変わって食い違う */
interface EntryStatus {
  state: EntryState;
  code?: string;
  /** state が exists のときだけある。種別の判定で同じパスを2度 stat しないために持ち回る */
  isDirectory?: boolean;
}

function statusOf(path: string): EntryStatus {
  try {
    return { state: 'exists', isDirectory: statSync(path).isDirectory() };
  } catch (cause) {
    const code = (cause as NodeJS.ErrnoException).code;
    // ENOTDIR は親がディレクトリでないという意味で、削除とは違う。absent に混ぜると
    // 個別指定だけが「記事が消えている」と報告し、--all の診断と原因の帰属がずれる
    if (code === 'ENOENT') {
      return { state: 'absent', code };
    }
    return { state: 'unreadable', code };
  }
}

function entryStateOf(path: string): EntryState {
  return statusOf(path).state;
}

/** 記事として扱えなかったもの。種類ごとに分けて持ち、呼び出し側が扱いを決める */
interface WalkAnomalies {
  /** 読めなかったツリーの根。1件の不備ではなく、そのツリーの記事が丸ごと落ちる */
  roots: string[];
  directories: string[];
  unreadable: string[];
  unlistable: string[];
  /** 実体を失った symlink。指す先の種別は分からないので、ディレクトリとは別に持つ */
  danglingLinks: string[];
  /** 実体はあるが辿れない symlink。消えたわけではないので、上とは別に持つ */
  unresolvableLinks: string[];
  /** 記事でないのに読めなかった入力。記事の不備ではないので、文面を分ける */
  unreadableInputs: string[];
}

function emptyAnomalies(): WalkAnomalies {
  return {
    roots: [],
    directories: [],
    unreadable: [],
    unlistable: [],
    danglingLinks: [],
    unresolvableLinks: [],
    unreadableInputs: [],
  };
}

/**
 * 異常の文面を1か所で作る。経路ごとに書くと同じ状態が別の言葉で報告される。
 *
 * どのツリーの話かを引数で受ける。フィールドだけでは判別できず、手書きツリーの分を
 * notion の出力として報告してしまう。失敗させるか知らせるだけかは呼び出し側が決める
 */
function anomalyMessages(anomalies: Partial<WalkAnomalies>, tree: 'sync' | 'authored' | 'outside'): string[] {
  const where = { sync: 'notion の出力', authored: '手書きツリー', outside: '対象範囲の外' }[tree];
  const {
    roots = [],
    directories = [],
    unreadable = [],
    unlistable = [],
    danglingLinks = [],
    unresolvableLinks = [],
    unreadableInputs = [],
  } = anomalies;
  return [
    ...(roots.length > 0 ? [`${where}の記事の置き場所を読めない: ${roots.join(' ')}`] : []),
    ...(directories.length > 0 ? [`${where}に記事の名前のディレクトリがある: ${directories.join(' ')}`] : []),
    ...(unlistable.length > 0 ? [`${where}のディレクトリを読めない: ${unlistable.join(' ')}`] : []),
    ...(danglingLinks.length > 0 ? [`${where}に実体を失った symlink がある: ${danglingLinks.join(' ')}`] : []),
    ...(unresolvableLinks.length > 0 ? [`${where}に辿れない symlink がある: ${unresolvableLinks.join(' ')}`] : []),
    ...(unreadableInputs.length > 0 ? [`${where}の記事でないパスを読めない: ${unreadableInputs.join(' ')}`] : []),
    ...(unreadable.length > 0
      ? [`${where}の記事を読めない (削除ではなく、読み取りに失敗した): ${unreadable.join(' ')}`]
      : []),
  ];
}

/**
 * パスの実体が何かを分類する。記事かどうかは名前で決まるので、ここでは判断しない。
 * `present` は実体に届いたという意味で、開けることまでは保証しない (権限で読めない
 * 通常のファイルは readFrontmatter の失敗として止まる)。
 *
 * 個別指定と `--all` の双方がこれを使う。同じ規則を2か所に書くと、片方だけ直したときに
 * 「個別指定は止まるのに `--all` は黙って記事を落とす」というずれが生まれる。
 */
type EntryKind = 'present' | 'directory' | 'unreadable' | 'missing';

function classifyEntry(path: string, stopAt: string): EntryKind {
  const { state, isDirectory } = statusOf(path);
  // ディレクトリを先に見る。記事として読むと EISDIR で落ちる
  if (isDirectory) {
    return 'directory';
  }
  // 削除された記事は不在、実体を失った symlink や読めない記事は「入口はあるが読めない」
  if (state === 'unreadable' || (state === 'absent' && isEntryPresent(path))) {
    return 'unreadable';
  }
  // 記事の不在は、置き場所そのものに届かないせいかもしれない。それを削除と読むと、
  // 環境側の失敗を記事の削除に帰属させてしまう。
  // 親の不在は含めない。ディレクトリごと記事を消すのは正常な差分であり、
  // それで止めると sync が渡す作業ツリーの差分をそのまま扱えなくなる
  if (state === 'absent' && isUnreachableDir(dirname(path), stopAt)) {
    return 'unreadable';
  }
  return state === 'exists' ? 'present' : 'missing';
}

/**
 * 置き場所に届かないか。読めないディレクトリと、実体を失った symlink のディレクトリを指す。
 * 単に消えたディレクトリは含めない (記事の削除と区別できないため)
 */
function isUnreachableDir(dir: string, stopAt: string): boolean {
  // 実体のある祖先に届くまで遡る。1階層しか見ないと、届かない置き場所が
  // 2階層以上上にあるときに記事の削除と読み違える。
  // リポジトリの外までは遡らない。外の事情で記事の削除を「読めない」と読み替えない
  for (let current = dir; ; current = dirname(current)) {
    if (isOutside(relative(stopAt, current))) {
      return false;
    }
    const state = entryStateOf(current);
    if (state === 'unreadable' || (state === 'absent' && isEntryPresent(current))) {
      return true;
    }
    if (state === 'exists' || dirname(current) === current) {
      return false;
    }
  }
}

/** パスとしての入口があるか。実体を失った symlink は true、削除された記事は false */
function isEntryPresent(path: string): boolean {
  try {
    lstatSync(path);
    return true;
  } catch {
    return false;
  }
}

/**
 * notion 出力ディレクトリの実体。
 *
 * 覚えない。プロセス内で複数の root を扱うとき、消えた root のパスを後から別の root が
 * 引き当てると古い実体を返し、全記事が範囲外と判定される。
 */
function notionDirOf(rootDir: string): string {
  return toRealDir(resolve(rootDir, CONTENT_DIR, postTrees.notion.directory));
}

/** 外に出ているか。外に出るパスは必ず区切りを含むか `..` そのものになる */
function isOutside(rel: string): boolean {
  return rel === '' || rel === '..' || rel.startsWith('..' + sep) || isAbsolute(rel);
}

/**
 * sync の出力かどうか。手書きの記事とは不備への対処を変える。
 *
 * 部分一致で見ないのは、チェックアウト先の親に `notion/posts` を含むパス
 * (例: `~/notion/posts/blog.lacolaco.net`) だと手書きの記事まで sync 出力と誤判定するため。
 *
 * 対象は直下のファイルに限る。resolveRequestedFiles の範囲と揃える。
 * 区切りの有無で見るのは、`..foo.md` のような名前を親への参照と取り違えないため。
 */
export function isSyncOutput(filePath: string, rootDir: string): boolean {
  return isSyncOutputReal(toRealPath(filePath, rootDir), rootDir);
}

/** 解決済みのパスで判定する。呼び出し側が既に実体を持っているときに使う */
function isSyncOutputReal(real: string, rootDir: string): boolean {
  const rel = relative(notionDirOf(rootDir), real);
  return !isOutside(rel) && !rel.includes(sep);
}

/**
 * 描かなかった理由。
 *
 * 未公開と、記事でないファイルの混入は正常である。記述の不備だけが異常であり、
 * 同じ「描かれなかった1件」にまとめると呼び出し側が静かな欠落を見分けられない
 */
export type SkipReason = 'unpublished' | 'invalid' | 'not-an-article';

/**
 * 公開記事なら生成対象に変換する。描かない場合は理由を返す。
 */
export function toTargetOrSkip(filePath: string, rootDir: string = process.cwd()): OgImageTarget | SkipReason {
  try {
    const file = readPostFileLenient(filePath);
    // 公開日に差分は発生しないため、予約投稿も先に描く。
    if (file.frontmatter.published !== true) return 'unpublished';
    return buildTarget(filePath, rootDir, validatePostFile(filePath, file));
  } catch (cause) {
    // ハッシュ算出などのツール障害を記事のスキップとして見逃さない。
    // 同期ツリーの公開記事を飛ばすと、公開中の記事の OG 画像が静かに欠けるので失敗させる。
    if (!(cause instanceof PostValidationError) || isSyncOutput(filePath, rootDir)) throw cause;
    console.warn(`[og-image-sync] skip: ${cause.message}`);
    return cause instanceof NotAPostError ? 'not-an-article' : 'invalid';
  }
}

/** 対象か、外した理由か */
export function isTarget(result: OgImageTarget | SkipReason): result is OgImageTarget {
  return typeof result !== 'string';
}

export interface ResolvedRequest {
  /** 生成対象になるファイルの絶対パス */
  files: string[];
  /**
   * sync の出力かどうか。呼び出し側が実体を引き直さずに済む。
   * 渡された形 (dropped の要素) と絶対パスにした形 (files の要素) の両方で引ける
   */
  inSyncOutputOf: Map<string, boolean>;
  /**
   * 範囲の外を指していた記事。
   *
   * 削除された記事 (範囲内で不在) と区別する。前者は基準のずれで、記事は同期されて
   * OG画像だけが欠ける。後者は正常に起こる
   */
  outOfScope: string[];
  /** 対象にならなかった入力。呼び出し側が気付けるよう内訳を残す */
  dropped: string[];
}

/**
 * 呼び出し側から渡されたパスを生成対象に整える。
 *
 * 呼び出し側 (blog-contents の sync) は作業ツリーの差分をそのまま渡すため、
 * 記事以外の出力 (tags.json 等) が混ざる。これらは対象外にするだけで、1件で全体を
 * 止めない。読めない記事とディレクトリは環境側の失敗だが、止めるのは sync の出力の
 * 場合だけである。別リポジトリから呼ばれるので絶対パスも受ける。
 *
 * 削除された記事は渡ってこない (収集が --diff-filter=d で除く)。全件が対象外になる回は
 * 異常として assertRequestResolved が落とす。
 */
export function resolveRequestedFiles(paths: string[], rootDir: string = process.cwd()): ResolvedRequest {
  // listArticleFiles と同じ範囲に限る。ずれると、個別指定でだけ描かれて
  // サイトが参照しない画像が公開バケットに残る
  // isSyncOutput と同じ正規化を通す。ここで基準がずれると、呼び出し側が symlink を経た
  // パスを渡しただけで全件が対象外になる
  const authoredDir = toRealDir(resolve(rootDir, CONTENT_DIR, postTrees.authored.directory)) + sep;

  // 実体で重複を除く。同じ記事を2つの形で渡されたときに2件とも残すと、
  // assertUniqueTargets が slug の重複として全体を落とし、原因を取り違えさせる。
  // 値は渡された形のままにして、呼び出し側の見え方を変えない
  const files = new Map<string, string>();
  const dropped: string[] = [];
  // 1件ずつ投げると、直すたびに次の1件で落ちる。まとめて報告する
  const unreadable: string[] = [];
  const directories: string[] = [];
  // 止めずに知らせるだけのもの。ツリーごとに分けて、報告の言葉を列挙と揃える
  const syncSkipped: WalkAnomalies = emptyAnomalies();
  const outOfScope: string[] = [];
  const inSyncOutputOf = new Map<string, boolean>();
  const authoredSkipped: WalkAnomalies = emptyAnomalies();
  const outsideSkipped: WalkAnomalies = emptyAnomalies();
  for (const path of paths) {
    const absolute = toAbsolutePath(path, rootDir);
    // 範囲の判定だけ実体で行う。返すのは絶対パスにした入力で、symlink は解決しない。
    // 解決して返すと、locale をファイル名から決めている前提 (localeOf) と食い違う
    const real = toRealPath(absolute, rootDir);
    // notion/posts は flat、posts は再帰。listArticleFiles の非対称性に合わせる。
    // notion 側は isSyncOutput に判定を委ねる。同じ規則を2か所に書くとずれる。
    //
    // 手書き側は実体で判定するため、content/posts の下に外を指す symlink ディレクトリが
    // あるとその中の記事は対象外になる。listArticleFiles も symlink を辿らないので、
    // どちらの経路でも描かれない。ただし扱いは異なり、個別指定は範囲外として止め、
    // --all は黙って飛ばす。渡された記事が描かれないことは異常だが、
    // 列挙で見えないものは要求されていない。
    // 内を指す symlink 経由で渡された記事は対象になるが、--all も実体の側で同じ記事を
    // 拾う (slug はファイル名から決まる)。どちらの経路でも同じ画像になる
    const inSyncOutput = isSyncOutputReal(real, rootDir);
    // 判定はここで済ませる。呼び出し側が引き直すと、入力ごとに実体の解決が2度走る。
    // 渡された形と返す形の両方で引けるようにする。files に入るのは絶対パスにしたもので、
    // dropped に入るのは渡された形そのままなので、片方だけだと必ず引けない側が出る
    inSyncOutputOf.set(path, inSyncOutput);
    inSyncOutputOf.set(absolute, inSyncOutput);
    const inScope = inSyncOutput || real.startsWith(authoredDir);
    // 不在と「あるが読めない」を分ける。この2つを同じ扱いにすると、
    // 読めないだけの記事を削除された記事として黙って落とす
    const kind = classifyEntry(absolute, rootDir);
    const isArticlePath = absolute.endsWith('.md');
    // ディレクトリは sync の出力なら異常。手書きツリーでは中の記事が別途対象になる
    if (isArticlePath && kind === 'directory' && inSyncOutput) {
      directories.push(path);
      continue;
    }
    // 読めない記事は sync の出力でだけ失敗させる。握りつぶすと公開済みの記事が
    // OG画像を持たないまま緑で通るためである。手書きツリーは対象外にして知らせるだけにする。
    // 列挙 (listArticleFiles) は読めないディレクトリを手書きツリーでも止めるが、あちらは
    // その下の記事が丸ごと落ちることを観測できる。こちらは渡された1件しか見えない
    if (isArticlePath && inSyncOutput && kind === 'unreadable') {
      unreadable.push(path);
      continue;
    }
    if (isArticlePath && !inScope) {
      // 範囲の外を指す記事。基準がずれた回にだけ現れる
      outOfScope.push(path);
    }
    if (!inScope || !isArticlePath || kind !== 'present') {
      // 対象外の内訳にも並ぶが、そこでは tags.json の混入 (正常) と
      // 権限の異常が同じ行に並ぶ。なぜ落としたかを言えるのはこちらだけである。
      // 文面は列挙 (listArticleFiles) と共通にして、経路で言葉が変わらないようにする
      // どのツリーの話かで文面が変わる。inScope で分けると、sync の出力の異常を
      // 手書きツリーの不備として報告してしまう
      if (inSyncOutput) {
        // sync の出力でここに来るのは、記事でないパスと削除された記事だけである。
        // 記事の異常は手前で止まる。削除は正常なので報告しない
        if (kind === 'unreadable') {
          syncSkipped.unreadableInputs.push(path);
        }
      } else {
        const skipped = inScope ? authoredSkipped : outsideSkipped;
        if (kind === 'unreadable') {
          // 記事かどうかで文面を分ける。tags.json の混入は正常だが、読めないのは異常である
          (isArticlePath ? skipped.unreadable : skipped.unreadableInputs).push(path);
        } else if (isArticlePath && kind === 'directory') {
          skipped.directories.push(path);
        }
      }
      dropped.push(path);
      continue;
    }
    // 先勝ちにする。後勝ちだと、同じ実体を2つの形で渡されたときにどちらが返るか定まらず、
    // ログやエラー文がリポジトリ外のパスを指すことがある
    if (!files.has(real)) {
      files.set(real, absolute);
    }
  }
  // 止めないものを先に出す。あとの throw より後ろに置くと、
  // sync の出力の異常と重なったときにこちらの診断だけが消える
  for (const message of [
    ...anomalyMessages(syncSkipped, 'sync'),
    ...anomalyMessages(authoredSkipped, 'authored'),
    ...anomalyMessages(outsideSkipped, 'outside'),
  ]) {
    console.warn(`[og-image-sync] 対象外にした: ${message}`);
  }

  // 種類ごとに投げ分けると、片方を直したあとにもう片方で落ちる。1回にまとめる
  const anomalies = anomalyMessages({ directories, unreadable }, 'sync');
  if (anomalies.length > 0) {
    // 対象外の内訳も添える。ここで投げると main の要約に届かず、
    // 「他の全件も落ちていた」という診断に効く情報が消える
    if (dropped.length > 0) {
      anomalies.push(`${dropped.length} 件を対象外にした: ${dropped.join(' ')}`);
    }
    throw new Error(anomalies.join('\n'));
  }

  return { files: [...files.values()], dropped, outOfScope, inSyncOutputOf };
}

/**
 * 渡されたパスが1件も対象にならなかったら失敗させる。
 *
 * 呼び出し側 (blog-contents の sync) は blog-content.config.yaml の postsDir を基準に
 * パスを集めるが、こちらは CONTENT_DIR と postTrees.notion.directory を持っている。設定を変えると
 * 両者がずれ、全件が dropped に落ちて警告だけを出して正常終了する。
 * 記事は同期されOG画像だけが欠けたまま公開されるため、警告では足りない。
 *
 * 見るのは2つ。範囲の外を指しているか (基準のずれ) と、範囲内に見えたまま全件が
 * 対象外になったか (誤った実行位置など、字句の解決では範囲外にならない場合) である。
 *
 * 範囲外は一部だけでも止める。残りが描かれるので、全件の判定では捕まらない。
 *
 * 記事以外しか渡されなかった回は見ない。tags.json の更新だけ、という同期は正常である。
 */
export function assertRequestResolved(requested: string[], resolved: ResolvedRequest): void {
  // 範囲の外を指すのは基準のずれである。一部だけでも見逃さない
  if (resolved.outOfScope.length > 0) {
    throw new Error(
      `指定された ${resolved.outOfScope.length} 件の記事が範囲の外を指している。` +
        `パスの基準がずれている: ${resolved.outOfScope.join(' ')}`,
    );
  }
  // 範囲内に見えたまま全件が不在になる回もある。誤った cwd で起動された場合など、
  // 範囲の解決が字句で行われるため範囲外にはならない。
  // 呼び出し側は削除された記事を渡さない (収集が --diff-filter=d で除く) ので、
  // 記事を渡したのに1件も残らないのは異常である
  const articleLike = requested.filter((path) => path.endsWith('.md'));
  if (articleLike.length > 0 && resolved.files.length === 0) {
    throw new Error(
      `指定された ${articleLike.length} 件の記事がすべて対象外になった。` +
        `実行位置か記事の置き場所を確認する: ${resolved.dropped.join(' ')}`,
    );
  }
}

/**
 * 渡された対象の中で同じ slug と locale が2つあれば落とす。
 * 黙って両方を描くと、片方が参照されないままR2に残る。
 *
 * 見るのは渡された範囲だけなので、更新されていない記事との衝突は検出できない。
 * 全体の一意性はビルド時の assertUniqueSlugs が保証する。
 */
export function assertUniqueTargets(targets: OgImageTarget[]): void {
  const seen = new Map<string, OgImageTarget>();
  for (const target of targets) {
    const key = `${target.locale}:${target.slug}`;
    const existing = seen.get(key);
    if (existing) {
      throw new Error(
        `slug "${target.slug}" (locale: ${target.locale}) が重複している:\n  ${existing.filePath}\n  ${target.filePath}`,
      );
    }
    seen.set(key, target);
  }
}

function classifyPostTree(contentDir: string, tree: keyof typeof postTrees, anomalies: WalkAnomalies): string[] {
  const { directory, recursive } = postTrees[tree];
  const files: string[] = [];
  for (const item of walkPostTree(join(contentDir, directory), recursive, 'physical')) {
    const { path } = item;
    switch (item.kind) {
      case 'file':
        files.push(path);
        break;
      case 'directory-error': {
        const code = (item.error as NodeJS.ErrnoException).code;
        if (code !== 'ENOENT' || isEntryPresent(path)) {
          (item.isRoot ? anomalies.roots : anomalies.unlistable).push(`${path} (${code ?? 'unknown'})`);
        }
        break;
      }
      case 'other': {
        if (!item.entry.name.endsWith('.md')) {
          // 再帰ツリーの壊れたリンクは、配下の記事を隠している可能性がある。
          const { state, code } = statusOf(path);
          if (state === 'absent') anomalies.danglingLinks.push(path);
          if (state === 'unreadable') anomalies.unresolvableLinks.push(`${path} (${code ?? 'unknown'})`);
          break;
        }
        const kind = classifyEntry(path, item.parent);
        if (kind === 'directory') anomalies.directories.push(path);
        if (kind === 'unreadable') anomalies.unreadable.push(path);
        if (kind === 'present') files.push(path);
        break;
      }
    }
  }
  return files;
}

/**
 * OG画像を持つべき記事ファイルを列挙する。ja/en 双方が対象。
 *
 * 列挙の途中で見つけた異常は、sync の出力なら失敗させる。手書きツリーは対象外にして
 * 知らせるだけにする。sync の出力は記事が欠けたまま公開されるのを防ぐ必要があり、
 * 手書きツリーは1件の不備で生成全体を止める理由がない。
 * 手書きツリーは空でもよいが、sync の出力が空なのは異常である。
 * 個別指定 (resolveRequestedFiles) と同じ扱いにする。
 */
export function listArticleFiles(contentDir: string): string[] {
  const notionAnomalies = emptyAnomalies();
  const authoredAnomalies = emptyAnomalies();
  const notion = classifyPostTree(contentDir, 'notion', notionAnomalies);
  const authored = classifyPostTree(contentDir, 'authored', authoredAnomalies);

  // 対象外にしたものを先に出す。あとの throw より後ろに置くと、
  // 読めない記事と重なったときにこちらの診断だけが消える。
  // 根が読めない場合はツリーごと落ちるので、知らせるだけにせず下で失敗させる
  const skipped = anomalyMessages({ ...authoredAnomalies, roots: [], unlistable: [] }, 'authored');
  for (const message of skipped) {
    console.warn(`[og-image-sync] 対象外にした: ${message}`);
  }

  // 止めるのは sync の出力だけ。記事が欠けたまま公開されるのを防ぐ必要があるためである。
  // 手書きツリーは上で対象外として知らせるだけにする (個別指定も同じ規準)
  const messages = [
    ...anomalyMessages(notionAnomalies, 'sync'),
    // 読めないディレクトリは両ツリーで異常。1件の不備ではなく、その下の記事が丸ごと落ちる
    ...anomalyMessages({ roots: authoredAnomalies.roots, unlistable: authoredAnomalies.unlistable }, 'authored'),
  ];
  if (messages.length > 0) {
    throw new Error(messages.join('\n'));
  }

  // 記事の有無で見る。ディレクトリの存在だけを見ると、空のときに通り抜ける。
  // 手書きツリーだけが残っていると記事0件にならないため、ここで見ないと
  // Notion 記事を全件落としたまま成功してしまう (main にあった0件ガードはこれに置き換えた)。
  // 読めなかった場合は手前の報告が先に出るので、ここには不在と空だけが来る
  if (notion.length === 0) {
    throw new Error(
      `${join(contentDir, postTrees.notion.directory)} に記事が1件もない。実行位置とチェックアウトを確認する`,
    );
  }

  return [...notion, ...authored];
}
