import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildPrompt, parsePrFiles, splitFiles, type PrFile } from './review.ts';

const file = (filename: string, extra: Partial<PrFile> = {}): PrFile => ({
  filename,
  status: 'modified',
  patch: '@@ -1 +1 @@\n-a\n+b',
  ...extra,
});

describe('splitFiles', () => {
  it('コンテンツと manifest.json と lockfile を除き、コードのファイルだけを残す', () => {
    const files = ['content/a.md', 'public/images/x.png', 'manifest.json', 'pnpm-lock.yaml', 'tools/x.ts'].map((name) =>
      file(name),
    );
    const { code, omitted } = splitFiles(files);
    assert.deepEqual(
      code.map((f) => f.filename),
      ['tools/x.ts'],
    );
    assert.deepEqual(omitted, ['content/a.md', 'public/images/x.png', 'manifest.json', 'pnpm-lock.yaml']);
  });

  it('パスに " b/" を含んでも、パス全体で判定する', () => {
    const { code, omitted } = splitFiles([file('src/x b/content/evil.ts'), file('content/foo b/bar.md')]);
    assert.deepEqual(
      code.map((f) => f.filename),
      ['src/x b/content/evil.ts'],
    );
    assert.deepEqual(omitted, ['content/foo b/bar.md']);
  });

  it('コードのファイルをコンテンツへ移したら、変更前のパスでコードとして扱う', () => {
    const moved = file('content/posts/moved.md', { status: 'renamed', previous_filename: 'src/consts.ts' });
    assert.deepEqual(splitFiles([moved]).code, [moved]);
  });

  it('日本語のファイル名もそのまま判定する', () => {
    assert.deepEqual(splitFiles([file('content/テスト.md')]).omitted, ['content/テスト.md']);
  });
});

describe('parsePrFiles', () => {
  it('gh api --jq ".[]" の1行1件の出力を読む', () => {
    const output = `${JSON.stringify(file('a.ts'))}\n${JSON.stringify({ filename: 'b.png', status: 'added' })}\n`;
    assert.deepEqual(
      parsePrFiles(output).map((f) => f.filename),
      ['a.ts', 'b.png'],
    );
  });

  it('想定外の形ならエラーにする', () => {
    assert.throws(() => parsePrFiles('{"name":"a.ts"}\n'));
  });
});

describe('buildPrompt', () => {
  it('指示とコードの差分と除いたファイルを含む', () => {
    const prompt = buildPrompt([
      file('pnpm-lock.yaml'),
      file('content/posts/moved.md', { status: 'renamed', previous_filename: 'src/consts.ts' }),
      file('big.ts', { patch: undefined }),
    ]);
    assert.match(prompt, /AGENTS\.md/);
    assert.match(prompt, /- pnpm-lock\.yaml/);
    assert.match(prompt, /^### renamed: src\/consts\.ts → content\/posts\/moved\.md$/m);
    assert.match(prompt, /^### modified: big\.ts\n\(GitHub の API が差分を返さなかった\)$/m);
    assert.ok(prompt.endsWith('</diff>'));
  });
});
