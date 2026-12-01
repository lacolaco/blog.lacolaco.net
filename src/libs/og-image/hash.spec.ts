import { describe, it, expect, afterEach } from 'vitest';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, writeFileSync, mkdirSync, cpSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { stringify as stringifyYaml } from 'yaml';
import {
  computeRendererFingerprint,
  getOgImageIdentity,
  OgImageSlugError,
  RENDERER_SOURCE_FILES,
  RENDERER_DEPENDENCIES,
} from './hash';

const markdown = '---\ntitle: テスト記事\n---\n\n本文である。\n';

const createdDirs: string[] = [];

afterEach(() => {
  for (const dir of createdDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

/** テスト終了時に片付ける一時ディレクトリを作る */
function createTempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  createdDirs.push(dir);
  return dir;
}

/** レンダラ実装ファイル群と、依存の解決済みバージョンを持つ擬似プロジェクトルートを作る */
function createFakeRoot(): string {
  const root = createTempDir('og-root-');
  for (const rel of RENDERER_SOURCE_FILES) {
    const path = join(root, rel);
    mkdirSync(dirname(path), { recursive: true });
    cpSync(join(process.cwd(), rel), path);
  }
  writeLockfile(root, defaultVersions());
  return root;
}

function writeLockfile(
  rootDir: string,
  versions: Record<string, string>,
  options: { section?: string; snapshots?: Record<string, unknown> } = {},
): void {
  const declared = Object.fromEntries(
    Object.entries(versions).map(([name, version]) => [name, { specifier: `^${version}`, version }]),
  );
  const snapshots =
    options.snapshots ??
    Object.fromEntries(Object.entries(versions).map(([name, version]) => [`${name}@${version}`, { dependencies: {} }]));
  writeFileSync(
    join(rootDir, 'pnpm-lock.yaml'),
    stringifyYaml({ importers: { '.': { [options.section ?? 'dependencies']: declared } }, snapshots }),
    'utf8',
  );
}

function defaultVersions(): Record<string, string> {
  return Object.fromEntries(RENDERER_DEPENDENCIES.map((name) => [name, '1.0.0']));
}

function prependBootLockfile(rootDir: string, pnpmVersion = '12.16.1'): void {
  const path = join(rootDir, 'pnpm-lock.yaml');
  const boot = stringifyYaml({
    lockfileVersion: '9.0',
    importers: {
      '.': {
        configDependencies: {},
        packageManagerDependencies: { pnpm: { specifier: pnpmVersion, version: pnpmVersion } },
      },
    },
    snapshots: { [`pnpm@${pnpmVersion}`]: {} },
  });
  writeFileSync(path, `---\n${boot}---\n${readFileSync(path, 'utf8')}`, 'utf8');
}

describe('computeRendererFingerprint', () => {
  it('16桁の小文字hexを返す', () => {
    expect(computeRendererFingerprint()).toMatch(/^[0-9a-f]{16}$/);
  });

  it('同じ実装ファイル群なら同じ値を返す', () => {
    const root = createFakeRoot();
    expect(computeRendererFingerprint(root)).toBe(computeRendererFingerprint(root));
  });

  it('本番ホスト名を変更するとfingerprintが変わる', () => {
    const root = createFakeRoot();
    const before = computeRendererFingerprint(root);
    writeFileSync(join(root, 'src/site-constants.ts'), "export const PRODUCTION_HOSTNAME = 'example.org';\n");

    expect(computeRendererFingerprint(root)).not.toBe(before);
  });

  it('boot documentの有無でfingerprintが変わらない', () => {
    const root = createFakeRoot();
    const before = computeRendererFingerprint(root);
    prependBootLockfile(root);

    expect(computeRendererFingerprint(root)).toBe(before);
  });

  it('boot documentのpnpmバージョンだけが変わってもfingerprintが変わらない', () => {
    const root = createFakeRoot();
    prependBootLockfile(root);
    const before = computeRendererFingerprint(root);
    writeLockfile(root, defaultVersions());
    prependBootLockfile(root, '12.17.0');

    expect(computeRendererFingerprint(root)).toBe(before);
  });

  it('boot documentがあっても描画依存の更新を検知する', () => {
    const root = createFakeRoot();
    prependBootLockfile(root);
    const before = computeRendererFingerprint(root);
    writeLockfile(root, { ...defaultVersions(), satori: '1.0.1' });
    prependBootLockfile(root);

    expect(computeRendererFingerprint(root)).not.toBe(before);
  });

  it('boot documentがあっても描画依存のsnapshot更新を検知する', () => {
    const root = createFakeRoot();
    prependBootLockfile(root);
    const before = computeRendererFingerprint(root);
    const versions = defaultVersions();
    const snapshots = Object.fromEntries(
      Object.entries(versions).map(([name, version]) => [
        `${name}@${version}`,
        { dependencies: name === 'satori' ? { 'yoga-layout': '3.2.2' } : {} },
      ]),
    );
    writeLockfile(root, versions, { snapshots });
    prependBootLockfile(root);

    expect(computeRendererFingerprint(root)).not.toBe(before);
  });

  it('project documentのsnapshot欠落をboot documentから補わない', () => {
    const root = createFakeRoot();
    const boot = readFileSync(join(root, 'pnpm-lock.yaml'), 'utf8');
    writeLockfile(root, defaultVersions(), { snapshots: {} });
    const project = readFileSync(join(root, 'pnpm-lock.yaml'), 'utf8');
    writeFileSync(join(root, 'pnpm-lock.yaml'), `---\n${boot}---\n${project}`, 'utf8');

    expect(() => computeRendererFingerprint(root)).toThrow(/snapshots/);
  });

  it.each(['boot', 'project'])('%s documentのYAMLが不正ならエラーになる', (target) => {
    const root = createFakeRoot();
    const path = join(root, 'pnpm-lock.yaml');
    const project = readFileSync(path, 'utf8');
    const invalid = 'importers: [\n';
    writeFileSync(path, target === 'boot' ? `---\n${invalid}---\n${project}` : `---\n${project}---\n${invalid}`);

    expect(() => computeRendererFingerprint(root)).toThrow(/flow sequence/i);
  });

  // 手動でバージョンを上げ忘れても、実装を変えれば必ず再生成が走ることを担保する
  it.each(RENDERER_SOURCE_FILES)('%s を変更するとfingerprintが変わる', (target) => {
    const root = createFakeRoot();
    const before = computeRendererFingerprint(root);
    writeFileSync(join(root, target), 'changed');

    expect(computeRendererFingerprint(root)).not.toBe(before);
  });

  // 描画に使う依存のバージョンが変わるとグリフ配置が変わりうる。
  // package.json の宣言は caret レンジを含むため、lockfileの解決済みバージョンを見る必要がある
  it.each(RENDERER_DEPENDENCIES)('%s の解決済みバージョンが変わるとfingerprintが変わる', (name) => {
    const root = createFakeRoot();
    const before = computeRendererFingerprint(root);
    writeLockfile(root, { ...defaultVersions(), [name]: '1.0.1' });

    expect(computeRendererFingerprint(root)).not.toBe(before);
  });

  // satori 等はレイアウトエンジンを推移的依存に持つため、自身のバージョンが動かなくても描画が変わる
  it.each(RENDERER_DEPENDENCIES)('%s の推移的依存が変わるとfingerprintが変わる', (name) => {
    const root = createFakeRoot();
    const before = computeRendererFingerprint(root);
    const versions = defaultVersions();
    const snapshots = Object.fromEntries(
      Object.entries(versions).map(([dep, version]) => [
        `${dep}@${version}`,
        { dependencies: dep === name ? { 'yoga-layout': '3.2.2' } : {} },
      ]),
    );
    writeLockfile(root, versions, { snapshots });

    expect(computeRendererFingerprint(root)).not.toBe(before);
  });

  // ビルド時にしか使わない依存は devDependencies に移されうる。宣言セクションで結果が変わってはいけない
  it.each(['devDependencies', 'optionalDependencies'])('%s で宣言された依存も読める', (section) => {
    const root = createFakeRoot();
    const before = computeRendererFingerprint(root);
    writeLockfile(root, defaultVersions(), { section });

    expect(computeRendererFingerprint(root)).toBe(before);
  });

  // 内容が同一なら別ディレクトリでも同じ値でなければならない (キャッシュ衝突の検出)
  it('内容が同一の別のrootDirでは同じ値を返す', () => {
    expect(computeRendererFingerprint(createFakeRoot())).toBe(computeRendererFingerprint(createFakeRoot()));
  });

  // 同じrootDirで実装を編集したとき、キャッシュが古い値を返してはいけない
  it('同じrootDirでも実装を編集すれば新しい値を返す', () => {
    const root = createFakeRoot();
    const before = computeRendererFingerprint(root);
    writeFileSync(join(root, RENDERER_SOURCE_FILES[0]), 'changed');

    expect(computeRendererFingerprint(root)).not.toBe(before);
  });

  // 握りつぶすと依存の更新を検知できず、古い描画が永久に配信され続ける
  it('lockfileの構造が想定と違うとエラーになる', () => {
    const root = createFakeRoot();
    writeFileSync(join(root, 'pnpm-lock.yaml'), stringifyYaml({ lockfileVersion: '9.0' }), 'utf8');

    expect(() => computeRendererFingerprint(root)).toThrow();
  });

  // 握りつぶすと推移的依存への感度を失ったまま気付けない
  it('lockfileにsnapshotsがないとエラーになる', () => {
    const root = createFakeRoot();
    writeLockfile(root, defaultVersions(), { snapshots: {} });

    expect(() => computeRendererFingerprint(root)).toThrow(/snapshots/);
  });

  it.each(RENDERER_DEPENDENCIES)('lockfileに %s がないとエラーになる', (missing) => {
    const root = createFakeRoot();
    const versions = Object.fromEntries(
      RENDERER_DEPENDENCIES.filter((dep) => dep !== missing).map((dep) => [dep, '1.0.0']),
    );
    writeLockfile(root, versions);

    expect(() => computeRendererFingerprint(root)).toThrow(missing);
  });
});

describe('getOgImageIdentity', () => {
  it('ファイル全文のバイト列から同じファイル名を返す', () => {
    const root = createFakeRoot();
    const filePath = join(root, 'post.md');
    const bytes = Buffer.concat([Buffer.from(markdown), Buffer.from([0xff])]);
    writeFileSync(filePath, bytes);
    const post = { filePath, slug: 'my-post', locale: 'ja' } satisfies Parameters<typeof getOgImageIdentity>[0];
    const hash = createHash('sha256')
      .update(`${computeRendererFingerprint(root)}\0`)
      .update(bytes)
      .digest('hex')
      .slice(0, 16);

    const identity = getOgImageIdentity(post, root);
    expect(identity.fileName).toBe(`my-post.ja.${hash}.png`);
    expect(getOgImageIdentity(post, root)).toEqual(identity);
  });

  it.each([
    ['frontmatterのタイトル', markdown.replace('テスト記事', '新しいタイトル')],
    ['本文', `${markdown}追記。\n`],
  ])('%sだけを変えてもファイル名が変わる', (_, changed) => {
    const dir = createTempDir('og-hash-');
    const filePath = join(dir, 'post.md');
    const post = { filePath, slug: 'my-post', locale: 'ja' } satisfies Parameters<typeof getOgImageIdentity>[0];
    writeFileSync(filePath, markdown);
    const before = getOgImageIdentity(post);
    writeFileSync(filePath, changed);

    expect(getOgImageIdentity(post).fileName).not.toBe(before.fileName);
  });

  it('レンダラの変更が複数の記事のファイル名に反映される', () => {
    const root = createFakeRoot();
    const posts = ['first', 'second'].map(
      (slug) =>
        ({
          filePath: join(root, `${slug}.md`),
          slug,
          locale: 'ja',
        }) satisfies Parameters<typeof getOgImageIdentity>[0],
    );
    for (const post of posts) {
      writeFileSync(post.filePath, markdown.replace('テスト記事', post.slug));
    }
    const before = posts.map((post) => getOgImageIdentity(post, root).fileName);
    writeFileSync(join(root, RENDERER_SOURCE_FILES[0]), 'changed');

    for (const [index, post] of posts.entries()) {
      expect(getOgImageIdentity(post, root).fileName).not.toBe(before[index]);
    }
  });

  it('slugと内容が同じでもlocaleが違えば別のファイル名になる', () => {
    const dir = createTempDir('og-hash-');
    const filePath = join(dir, 'post.md');
    writeFileSync(filePath, markdown);

    const ja = getOgImageIdentity({ filePath, slug: 'my-post', locale: 'ja' });
    const en = getOgImageIdentity({ filePath, slug: 'my-post', locale: 'en' });
    expect(ja.fileName).toMatch(/^my-post\.ja\.[0-9a-f]{16}\.png$/);
    expect(en.fileName).toBe(ja.fileName.replace('.ja.', '.en.'));
  });

  it('R2のキーとURLのパスを返し、URLのパスはslugの記号を符号化する', () => {
    const dir = createTempDir('og-hash-');
    const filePath = join(dir, 'post.md');
    writeFileSync(filePath, markdown);

    const identity = getOgImageIdentity({ filePath, slug: 'a #?%', locale: 'ja' });
    expect(identity.objectKey).toBe(`og/${identity.fileName}`);
    expect(identity.urlPath).toBe(`og/${encodeURIComponent(identity.fileName)}`);
    expect(identity.urlPath.startsWith('og/a%20%23%3F%25.ja.')).toBe(true);
  });

  it.each(['a/b', 'a\\b', '..', 'og'])('キーに使えないslug "%s" は失敗する', (slug) => {
    const dir = createTempDir('og-hash-');
    const filePath = join(dir, 'post.md');
    writeFileSync(filePath, markdown);

    expect(() => getOgImageIdentity({ filePath, slug, locale: 'ja' })).toThrow(OgImageSlugError);
  });
});
