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

test('Gemini API の v1 に gemini-3.8-flash で問い合わせる', async (t) => {
  const root = mkdtempSync(join(tmpdir(), 'auto-translate-main-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const posts = join(root, 'notion/posts');
  mkdirSync(posts, { recursive: true });
  writeFileSync(
    join(posts, 'a.md'),
    '---\nlocale: ja\nauto_translate: true\n---\n\n本文\n\n```ts\n// コメント\nconst a = 1;\n```\n',
  );

  // 翻訳・校正・コード翻訳の 3 クライアントがすべて呼ばれるよう、どのスキーマにも合う応答を返す。
  // body_en は構造検証を通すため入力のテンプレートをそのまま返す
  const requests: { url: string; systemInstruction: string }[] = [];
  t.mock.method(globalThis, 'fetch', async (input: string | URL | Request, init?: RequestInit) => {
    const request = new Request(input, init);
    const url = request.url;
    const body = JSON.parse(await request.text()) as {
      contents: { parts: { text: string }[] }[];
      systemInstruction: { parts: { text: string }[] };
      generationConfig: { responseMimeType?: string; responseSchema?: unknown };
    };
    assert.equal(body.generationConfig.responseMimeType, 'application/json');
    assert.ok(body.generationConfig.responseSchema);
    requests.push({ url, systemInstruction: body.systemInstruction.parts[0].text });
    const text = body.contents[0].parts[0].text;
    const output = {
      title_en: 'Title',
      body_en: text.split('Body:\n')[1] ?? 'Body',
      ok: true,
      issues: [],
      translated_code: text,
    };
    return new Response(
      JSON.stringify({ candidates: [{ content: { role: 'model', parts: [{ text: JSON.stringify(output) }] } }] }),
      { status: 200, headers: { 'content-type': 'application/json' } },
    );
  });
  t.mock.method(console, 'warn', () => {});
  t.mock.method(console, 'error', () => {});
  t.mock.method(console, 'log', () => {});
  t.mock.method(console, 'info', () => {});
  const previous = { key: process.env.GEMINI_API_KEY, model: process.env.GEMINI_MODEL };
  process.env.GEMINI_API_KEY = 'test-key';
  delete process.env.GEMINI_MODEL;
  t.after(() => {
    for (const [name, value] of [
      ['GEMINI_API_KEY', previous.key],
      ['GEMINI_MODEL', previous.model],
    ] as const) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  });

  await main(root);

  assert.equal(new Set(requests.map((r) => r.systemInstruction)).size, 3);
  for (const { url } of requests) {
    assert.equal(new URL(url).pathname, '/v1/models/gemini-3.8-flash:generateContent');
  }
});
