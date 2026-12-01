import { strict as assert } from 'node:assert';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, describe } from 'node:test';
import { NotAPostError, PostValidationError, readPostFileLenient } from '../post-file-reader/index.ts';
import { classifyFile, jaToEnPath, readEn } from './discover.ts';

const JA_AUTO_ON = { locale: 'ja', auto_translate: true };
const JA_AUTO_OFF = { locale: 'ja', auto_translate: false };
const JA_NO_FLAG = { locale: 'ja' };
const EN_AUTO = { locale: 'en', auto_translated_from: 'a'.repeat(64) };
const EN_MANUAL = { locale: 'en', title: 'Manual translation' };

const PATHS = { ja: '/x/foo.md', en: '/x/foo.en.md' } as const;

for (const [frontmatter, reason] of [
  ['locale: ja\nauto_translate: false', 'auto-translate-disabled'],
  ['locale: en\nauto_translate: true', 'not-ja-locale'],
]) {
  test(`記事の必須項目がなくても翻訳対象外なら skip する (${reason})`, (t) => {
    const root = mkdtempSync(join(tmpdir(), 'auto-translate-'));
    t.after(() => rmSync(root, { recursive: true, force: true }));
    const jaPath = join(root, 'post.md');
    writeFileSync(jaPath, `---\n${frontmatter}\n---\n\nbody\n`);
    assert.deepEqual(
      classifyFile({
        jaPath,
        enPath: jaToEnPath(jaPath),
        ja: readPostFileLenient(jaPath).frontmatter,
        en: undefined,
      }),
      { kind: 'skip', reason },
    );
  });
}

test('既存 en が壊れていてもファイル不在として扱わない', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'auto-translate-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const en = join(root, 'post.en.md');
  assert.equal(readEn(en), undefined);
  writeFileSync(en, 'body\n');
  assert.throws(() => readEn(en), NotAPostError);
  writeFileSync(en, '---\n: not valid yaml :\n  - missing\n---\n\nbody\n');
  assert.throws(() => readEn(en), PostValidationError);
  assert.throws(() => readEn(root), { code: 'EISDIR' });
});

test('必須項目を欠く手動 en も保護する', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'auto-translate-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const enPath = join(root, 'post.en.md');
  writeFileSync(enPath, '---\nlocale: en\n---\n\nbody\n');
  const en = readEn(enPath);
  assert.ok(en);
  assert.equal(en.body, 'body\n');
  assert.equal(
    classifyFile({ jaPath: join(root, 'post.md'), enPath, ja: JA_AUTO_ON, en: en.frontmatter }).kind,
    'protect-manual',
  );
});

describe('classifyFile', () => {
  test('ja + auto_translate=true + en 不在 → translate', () => {
    const action = classifyFile({ jaPath: PATHS.ja, enPath: PATHS.en, ja: JA_AUTO_ON, en: undefined });
    assert.equal(action.kind, 'translate');
  });

  test('ja + auto_translate=true + auto en あり → evaluate-cache', () => {
    const action = classifyFile({ jaPath: PATHS.ja, enPath: PATHS.en, ja: JA_AUTO_ON, en: EN_AUTO });
    assert.equal(action.kind, 'evaluate-cache');
  });

  test('ja + auto_translate=true + 手動 en あり → protect-manual', () => {
    const action = classifyFile({ jaPath: PATHS.ja, enPath: PATHS.en, ja: JA_AUTO_ON, en: EN_MANUAL });
    assert.equal(action.kind, 'protect-manual');
  });

  test('ja + auto_translate=false + en 不在 → skip', () => {
    const action = classifyFile({ jaPath: PATHS.ja, enPath: PATHS.en, ja: JA_AUTO_OFF, en: undefined });
    assert.equal(action.kind, 'skip');
  });

  test('ja + auto_translate=false + auto en あり → delete-orphan', () => {
    const action = classifyFile({ jaPath: PATHS.ja, enPath: PATHS.en, ja: JA_AUTO_OFF, en: EN_AUTO });
    assert.equal(action.kind, 'delete-orphan');
  });

  test('ja + auto_translate=false + 手動 en あり → skip（手動 en は touch しない）', () => {
    const action = classifyFile({ jaPath: PATHS.ja, enPath: PATHS.en, ja: JA_AUTO_OFF, en: EN_MANUAL });
    assert.equal(action.kind, 'skip');
  });

  test('ja + auto_translate フラグ不在 → auto_translate=false と同等', () => {
    const action = classifyFile({ jaPath: PATHS.ja, enPath: PATHS.en, ja: JA_NO_FLAG, en: undefined });
    assert.equal(action.kind, 'skip');
  });

  test('locale=en の入力 → skip（en は翻訳ソースになり得ない）', () => {
    const action = classifyFile({
      jaPath: PATHS.ja,
      enPath: PATHS.en,
      ja: { locale: 'en', auto_translate: true },
      en: undefined,
    });
    assert.equal(action.kind, 'skip');
  });

  test('translate アクションは jaPath と enPath を返す', () => {
    const action = classifyFile({ jaPath: PATHS.ja, enPath: PATHS.en, ja: JA_AUTO_ON, en: undefined });
    if (action.kind !== 'translate') throw new Error('expected translate');
    assert.equal(action.jaPath, PATHS.ja);
    assert.equal(action.enPath, PATHS.en);
  });

  test('evaluate-cache アクションは jaPath と enPath を返す', () => {
    const action = classifyFile({ jaPath: PATHS.ja, enPath: PATHS.en, ja: JA_AUTO_ON, en: EN_AUTO });
    if (action.kind !== 'evaluate-cache') throw new Error('expected evaluate-cache');
    assert.equal(action.jaPath, PATHS.ja);
    assert.equal(action.enPath, PATHS.en);
  });

  test('protect-manual アクションは jaPath と enPath を返す', () => {
    const action = classifyFile({ jaPath: PATHS.ja, enPath: PATHS.en, ja: JA_AUTO_ON, en: EN_MANUAL });
    if (action.kind !== 'protect-manual') throw new Error('expected protect-manual');
    assert.equal(action.jaPath, PATHS.ja);
    assert.equal(action.enPath, PATHS.en);
  });

  test('delete-orphan アクションは jaPath と enPath を返す', () => {
    const action = classifyFile({ jaPath: PATHS.ja, enPath: PATHS.en, ja: JA_AUTO_OFF, en: EN_AUTO });
    if (action.kind !== 'delete-orphan') throw new Error('expected delete-orphan');
    assert.equal(action.jaPath, PATHS.ja);
    assert.equal(action.enPath, PATHS.en);
  });
});

describe('en path 算出', () => {
  test('jaToEnPath: foo.md → foo.en.md', () => {
    assert.equal(jaToEnPath('/some/dir/foo.md'), '/some/dir/foo.en.md');
  });

  test('jaToEnPath: ネスト構造でも .en.md 拡張が付く', () => {
    assert.equal(jaToEnPath('content/notion/posts/abc-def.md'), 'content/notion/posts/abc-def.en.md');
  });
});
