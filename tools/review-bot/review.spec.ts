import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildPrompt, filterDiff } from './review.ts';

const section = (path: string) =>
  `diff --git a/${path} b/${path}\nindex 1..2 100644\n--- a/${path}\n+++ b/${path}\n@@ -1 +1 @@\n-a\n+b\n`;
const DIFF = ['content/a.md', 'public/images/x.png', 'manifest.json', 'pnpm-lock.yaml', 'tools/x.ts']
  .map(section)
  .join('');

describe('filterDiff', () => {
  it('コンテンツと manifest.json と lockfile を除き、コードのファイルだけを残す', () => {
    const { included, omitted } = filterDiff(DIFF);
    assert.equal(included, section('tools/x.ts'));
    assert.deepEqual(omitted, ['content/a.md', 'public/images/x.png', 'manifest.json', 'pnpm-lock.yaml']);
  });

  it('diff の見出しを解釈できなければエラーにする', () => {
    assert.throws(() => filterDiff('diff --git broken\n'), /Unexpected diff header/);
  });
});

describe('buildPrompt', () => {
  it('指示と絞った diff と除いたファイルを含む', () => {
    const prompt = buildPrompt(DIFF);
    assert.match(prompt, /AGENTS\.md/);
    assert.match(prompt, /- pnpm-lock\.yaml/);
    assert.ok(prompt.endsWith(`<diff>\n${section('tools/x.ts')}\n</diff>`));
  });
});
