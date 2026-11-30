import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { main } from './main.ts';

for (const autoTranslate of [false, true]) {
  test(`空の en frontmatter は auto_translate=${autoTranslate} でも当該記事だけ失敗する`, async (t) => {
    const root = mkdtempSync(join(tmpdir(), 'auto-translate-main-'));
    t.after(() => rmSync(root, { recursive: true, force: true }));
    const posts = join(root, 'notion/posts');
    mkdirSync(posts, { recursive: true });
    const ja = (enabled: boolean) => `---\nlocale: ja\nauto_translate: ${enabled}\n---\n\nBody\n`;
    const emptyEn = new Map([
      [join(posts, 'a.en.md'), '---\n---\n\nBody\n'],
      [join(posts, 'b.en.md'), '---\n\n---\n\nBody\n'],
    ]);
    for (const [enPath, content] of emptyEn) {
      writeFileSync(enPath, content);
      writeFileSync(enPath.replace(/\.en\.md$/, '.md'), ja(autoTranslate));
    }
    const brokenJa = join(posts, 'c.md');
    writeFileSync(brokenJa, '---\n\n---\n\nBody\n');
    writeFileSync(join(posts, 'z.md'), ja(false));

    t.mock.method(console, 'warn', () => {});
    const errors = t.mock.method(console, 'error', () => {});
    const logs = t.mock.method(console, 'log', () => {});
    const previousKey = process.env.GEMINI_API_KEY;
    process.env.GEMINI_API_KEY = 'test-key';
    t.after(() => {
      if (previousKey === undefined) delete process.env.GEMINI_API_KEY;
      else process.env.GEMINI_API_KEY = previousKey;
    });
    await main(root);

    const messages = errors.mock.calls.map(({ arguments: args }) => String(args[0]));
    for (const [enPath, content] of emptyEn) {
      assert.ok(messages.some((message) => message.includes(enPath) && /protect potentially manual en/.test(message)));
      assert.equal(readFileSync(enPath, 'utf8'), content);
    }
    assert.ok(messages.some((message) => message.includes(brokenJa) && /frontmatter/.test(message)));
    assert.deepEqual(
      logs.mock.calls.find(({ arguments: args }) => args[0] === '[auto-translate] summary:')?.arguments[1],
      { translated: 0, frontmatterOnly: 0, skipped: 1, deleted: 0, failed: 3, protectedManual: 0 },
    );
  });
}
