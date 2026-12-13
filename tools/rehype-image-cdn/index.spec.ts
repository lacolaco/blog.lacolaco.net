import { strict as assert } from 'node:assert';
import { describe, test } from 'node:test';
import rehypeParse from 'rehype-parse';
import rehypeStringify from 'rehype-stringify';
import { unified } from 'unified';
import { MEDIA_FRONTMATTER_KEY, type MediaFrontmatterImage } from '../../src/libs/cms/media-frontmatter.ts';
import rehypeImageCdn from './index.ts';

const ORIGIN = 'https://media.lacolaco.net';
const PNG = `${ORIGIN}/aaa.png`;

// renderMarkdown が記事の frontmatter として渡す画像の寸法は、file.data.astro.frontmatter に載る
async function processHtml(html: string, images: MediaFrontmatterImage[] = []) {
  const file = { value: html, data: { astro: { frontmatter: { [MEDIA_FRONTMATTER_KEY]: images } } } };
  const result = await unified()
    .use(rehypeParse, { fragment: true })
    .use(rehypeImageCdn)
    .use(rehypeStringify)
    .process(file);
  return String(result);
}

describe('rehypeImageCdn', () => {
  describe('media.lacolaco.net の画像', () => {
    test('記事の media にある寸法が width/height になり、src は変わらない', async () => {
      const output = await processHtml(`<img src="${PNG}" alt="a">`, [{ url: PNG, width: 640, height: 480 }]);
      assert.ok(output.includes(`src="${PNG}"`));
      assert.ok(output.includes('width="640"'));
      assert.ok(output.includes('height="480"'));
    });

    test('srcset に 4 幅の Cloudflare Image Resizing URL が同じ origin で生成される', async () => {
      const output = await processHtml(`<img src="${PNG}" alt="a">`, [{ url: PNG, width: 640, height: 480 }]);
      for (const w of [480, 768, 1024, 1536]) {
        assert.ok(output.includes(`${ORIGIN}/cdn-cgi/image/width=${w},format=auto/aaa.png ${w}w`), `${w}w`);
      }
      assert.ok(output.includes('sizes="(min-width: 768px) 768px, calc(100vw - 32px)"'));
    });

    test('寸法が分からない画像は width/height を付けず、srcset と loading は付ける', async () => {
      const output = await processHtml(`<img src="${PNG}" alt="a">`, [{ url: PNG }]);
      assert.ok(!output.includes('width="'));
      assert.ok(!output.includes('height="'));
      assert.ok(output.includes('/cdn-cgi/image/width=480,format=auto/aaa.png 480w'));
      assert.ok(output.includes('loading="lazy"'));
      assert.ok(output.includes('decoding="async"'));
    });

    test('src と media の URL でパーセントエンコードが違っても寸法を引ける', async () => {
      const raw = `${ORIGIN}/日本 語.png`;
      const encoded = `${ORIGIN}/%E6%97%A5%E6%9C%AC%20%E8%AA%9E.png`;
      const output = await processHtml(`<img src="${raw}" alt="a">`, [{ url: encoded, width: 640, height: 480 }]);
      assert.ok(output.includes('width="640"'));
      assert.ok(output.includes('height="480"'));
    });

    test('media の一覧が空でも変換できる', async () => {
      const output = await processHtml(`<img src="${PNG}" alt="a">`);
      assert.ok(output.includes('/cdn-cgi/image/width=480,format=auto/aaa.png 480w'));
    });

    test('寸法は URL が一致する画像にだけ付く', async () => {
      const other = `${ORIGIN}/bbb.png`;
      const output = await processHtml(`<img src="${other}" alt="a">`, [{ url: PNG, width: 640, height: 480 }]);
      assert.ok(!output.includes('width="'));
    });

    test('既存の loading/decoding 属性は上書きしない', async () => {
      const output = await processHtml(`<img src="${PNG}" alt="a" loading="eager" decoding="sync">`);
      assert.ok(output.includes('loading="eager"'));
      assert.ok(output.includes('decoding="sync"'));
    });

    for (const ext of ['jpg', 'jpeg', 'webp']) {
      test(`.${ext} も srcset が生成される`, async () => {
        const output = await processHtml(`<img src="${ORIGIN}/c.${ext}" alt="a">`);
        assert.ok(output.includes(`/cdn-cgi/image/width=480,format=auto/c.${ext} 480w`));
      });
    }

    test('GIF は srcset/sizes を付けず、寸法だけ付ける', async () => {
      const gif = `${ORIGIN}/anim.gif`;
      const output = await processHtml(`<img src="${gif}" alt="a">`, [{ url: gif, width: 10, height: 20 }]);
      assert.ok(!output.includes('srcset'));
      assert.ok(!output.includes('sizes'));
      assert.ok(output.includes('width="10"'));
    });
  });

  describe('対象外', () => {
    test('外部の画像には一切触れない', async () => {
      const output = await processHtml('<img src="https://example.com/x.png" alt="a">');
      assert.equal(output, '<img src="https://example.com/x.png" alt="a">');
    });

    test('video には触れない', async () => {
      const html = `<video src="${ORIGIN}/v.mp4" controls></video>`;
      assert.equal(await processHtml(html), html);
    });
  });
});
