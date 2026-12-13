import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildPrompt, parseKind, toolsFor } from './review.ts';

describe('buildPrompt', () => {
  it('content のプロンプトは文面チェックの指示と diff を含む', () => {
    const prompt = buildPrompt('content', 'diff --git a/content/a.md b/content/a.md');
    assert.match(prompt, /文面チェック/);
    assert.match(prompt, /<diff>\ndiff --git a\/content\/a\.md b\/content\/a\.md\n<\/diff>$/);
  });

  it('code のプロンプトは AGENTS.md の参照を指示する', () => {
    assert.match(buildPrompt('code', ''), /AGENTS\.md/);
  });
});

describe('toolsFor', () => {
  it('content にはツールを渡さない', () => {
    assert.deepEqual(toolsFor('content'), []);
  });

  it('code には読み取りのツールだけを渡す', () => {
    assert.deepEqual(toolsFor('code'), ['Read', 'Glob', 'Grep']);
  });
});

describe('parseKind', () => {
  it('content と code を受け付ける', () => {
    assert.equal(parseKind('content'), 'content');
    assert.equal(parseKind('code'), 'code');
  });

  it('それ以外は使い方のエラーにする', () => {
    assert.throws(() => parseKind(undefined), /Usage/);
    assert.throws(() => parseKind('renovate'), /Usage/);
  });
});
