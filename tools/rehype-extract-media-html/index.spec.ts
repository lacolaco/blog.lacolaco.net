import { strict as assert } from 'node:assert';
import { describe, test } from 'node:test';
import rehypeStringify from 'rehype-stringify';
import remarkParse from 'remark-parse';
import remarkRehype from 'remark-rehype';
import { unified } from 'unified';
import rehypeImageCdn from '../rehype-image-cdn/index.ts';
import rehypeExtractMediaHtml from './index.ts';

const IMG = 'https://media.lacolaco.net/pic.png';

async function processMarkdown(md: string) {
  const result = await unified()
    // allowDangerousHtml: true で markdown 内の生 HTML を hast の raw ノードとして残す
    // (astro と同じ前段挙動)
    .use(remarkParse)
    .use(remarkRehype, { allowDangerousHtml: true })
    .use(rehypeExtractMediaHtml)
    .use(rehypeStringify, { allowDangerousHtml: true })
    .process(md);
  return String(result);
}

async function processMarkdownWithImageCdn(md: string) {
  const result = await unified()
    .use(remarkParse)
    .use(remarkRehype, { allowDangerousHtml: true })
    .use(rehypeExtractMediaHtml)
    .use(rehypeImageCdn)
    .use(rehypeStringify, { allowDangerousHtml: true })
    .process({ value: md, data: { astro: { frontmatter: {} } } });
  return String(result);
}

describe('rehypeExtractMediaHtml', () => {
  test('<img src="https://media.lacolaco.net/..."> を含む raw HTML が element に展開される', async () => {
    const html = await processMarkdown(`<img src="${IMG}" alt="cap">\n`);
    assert.ok(html.includes(`<img src="${IMG}" alt="cap">`));
  });

  test('<figure><img><figcaption></figure> 全体が element に展開される', async () => {
    const md = `<figure>\n  <img src="${IMG}" alt="cap">\n  <figcaption>cap</figcaption>\n</figure>\n`;
    const html = await processMarkdown(md);
    assert.ok(html.includes('<figure>'));
    assert.ok(html.includes(`<img src="${IMG}" alt="cap">`));
    assert.ok(html.includes('<figcaption>cap</figcaption>'));
    assert.ok(html.includes('</figure>'));
  });

  test('raw HTML の画像は rehype-image-cdn の対象になる (パイプライン統合)', async () => {
    const md = `<figure><img src="${IMG}" alt="cap"><figcaption>c</figcaption></figure>\n`;
    const html = await processMarkdownWithImageCdn(md);
    assert.ok(html.includes('srcset="https://media.lacolaco.net/cdn-cgi/image/width=480,format=auto/pic.png 480w'));
  });

  test('src が media.lacolaco.net 以外を指す <img> は raw のまま (外部画像に触らない)', async () => {
    const md = '<img src="https://other.example.com/x.png" alt="ext">\n';
    const html = await processMarkdown(md);
    assert.ok(html.includes('<img src="https://other.example.com/x.png" alt="ext">'));
  });

  test('<img> を含まない raw HTML はそのまま raw として残される (副作用なし)', async () => {
    const html = await processMarkdown('<details><summary>title</summary>body</details>\n');
    assert.ok(html.includes('<details><summary>title</summary>body</details>'));
  });

  test('説明テキスト中の `<img>` は誤検知しない (raw のまま)', async () => {
    const md = '<p>The <img> tag is defined in HTML.</p>\n';
    const html = await processMarkdown(md);
    assert.ok(html.includes('<p>The <img> tag is defined in HTML.</p>'));
  });

  test('HTML コメント中の <img> 言及は誤検知しない (raw のまま)', async () => {
    const md = `<!-- <img src="${IMG}"> sample -->\n`;
    const html = await processMarkdown(md);
    assert.ok(html.includes(`<!-- <img src="${IMG}"> sample -->`));
  });

  test('大文字の <IMG> や <Img> も element 化される (case-insensitive)', async () => {
    const upper = await processMarkdown(`<IMG src="${IMG}" alt="U">\n`);
    assert.ok(upper.includes(`<img src="${IMG}" alt="U">`));
    const mixed = await processMarkdown(`<Img src="${IMG}" alt="M">\n`);
    assert.ok(mixed.includes(`<img src="${IMG}" alt="M">`));
  });

  test('markdown 構文の段落や image (![]()) は影響を受けない', async () => {
    const html = await processMarkdown(`plain paragraph\n\n![alt](${IMG})\n`);
    assert.ok(html.includes('<p>plain paragraph</p>'));
    assert.ok(html.includes(`<img src="${IMG}" alt="alt">`));
  });
});
