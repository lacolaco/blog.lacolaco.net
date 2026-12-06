import { strict as assert } from 'node:assert';
import { before, describe, test } from 'node:test';
import type { MarkdownRenderer } from '@astrojs/markdown-remark';
import { MEDIA_FRONTMATTER_KEY, type MediaFrontmatterImage } from '../../src/libs/cms/media-frontmatter.ts';
import { createMarkdownConfig } from './index.ts';

const MEDIA = 'https://media.lacolaco.net';

let renderer: MarkdownRenderer;

// 記事の HTML はサイトの設定が組み立てた処理系を通して作られる。
// ここでは astro.config.ts が使うものと同じ設定を渡して Markdown を変換する。
// images は loader が renderMarkdown に渡す frontmatter と同じ形で、画像の寸法を運ぶ
async function render(markdown: string, images: MediaFrontmatterImage[] = []): Promise<string> {
  const result = await renderer.render(markdown, { frontmatter: { [MEDIA_FRONTMATTER_KEY]: images } });
  return result.code;
}

before(async () => {
  const config = createMarkdownConfig();
  renderer = await config.processor.createRenderer({
    syntaxHighlight: config.syntaxHighlight,
    shikiConfig: config.shikiConfig,
  });
});

describe('Markdown の処理系', () => {
  test('remark / rehype のプラグインを実行できる unified である (Sätteri ではない)', () => {
    assert.equal(createMarkdownConfig().processor.name, 'unified');
  });

  describe('数式', () => {
    test('インライン数式は KaTeX の inline 要素になる', async () => {
      const html = await render('式は $a^2 + b^2$ です。');
      assert.match(html, /<span class="katex">/);
      assert.doesNotMatch(html, /katex-display/);
    });

    test('ブロック数式は KaTeX の display 要素になる', async () => {
      const html = await render('$$\n\\frac{a}{b}\n$$');
      assert.match(html, /<span class="katex-display">/);
    });
  });

  describe('Mermaid', () => {
    test('mermaid のコードブロックは pre.mermaid になり、コードの色付けを受けない', async () => {
      const html = await render('```mermaid\ngraph TD; A-->B;\n```');
      assert.match(html, /<pre class="mermaid">/);
      assert.doesNotMatch(html, /astro-code/);
    });
  });

  describe('GitHub 形式の注記', () => {
    for (const kind of ['note', 'tip', 'important', 'warning', 'caution']) {
      test(`${kind.toUpperCase()} は markdown-alert-${kind} になる`, async () => {
        const html = await render(`> [!${kind.toUpperCase()}]\n> 本文`);
        assert.match(html, new RegExp(`<div class="markdown-alert markdown-alert-${kind}"`));
        assert.match(html, /class="markdown-alert-title"/);
      });
    }
  });

  describe('絵文字', () => {
    test('ショートコードは絵文字に置き換わる', async () => {
      const html = await render('完了 :tada:');
      assert.doesNotMatch(html, /:tada:/);
      assert.match(html, /🎉|emoji/);
    });
  });

  describe('改行', () => {
    test('段落内の改行は br になる', async () => {
      const html = await render('1行目\n2行目');
      assert.match(html, /1行目<br>\n2行目/);
    });
  });

  describe('記事の画像', () => {
    test('raw HTML の img に CMS が持つ寸法と srcset が付く', async () => {
      const url = `${MEDIA}/pic.png`;
      const html = await render(`<img src="${url}" alt="例">`, [{ url, width: 640, height: 480 }]);
      assert.match(html, new RegExp(`src="${url}"`));
      assert.match(html, /width="640"/);
      assert.match(html, /height="480"/);
      assert.match(html, /loading="lazy"/);
      assert.match(html, /decoding="async"/);
      assert.match(html, new RegExp(`srcset="${MEDIA}/cdn-cgi/image/width=480,format=auto/pic.png 480w`));
      assert.match(html, /sizes="/);
    });

    test('寸法が分からない画像は srcset だけが付く', async () => {
      const html = await render(`<img src="${MEDIA}/pic.png" alt="例">`);
      assert.doesNotMatch(html, / width="/);
      assert.doesNotMatch(html, / height="/);
      assert.match(html, /srcset="/);
    });

    test('Markdown 記法の画像にも寸法と srcset が付く', async () => {
      const url = `${MEDIA}/pic.png`;
      const html = await render(`![代替](${url})`, [{ url, width: 2, height: 1 }]);
      assert.match(html, /width="2"/);
      assert.match(html, /srcset="/);
    });

    test('video の src は書き換えない', async () => {
      const html = await render(`<video src="${MEDIA}/demo.mp4" controls></video>`);
      assert.match(html, new RegExp(`<video[^>]*src="${MEDIA}/demo.mp4"`));
    });
  });

  describe('埋め込み', () => {
    test('Twitter の投稿 URL は tweet の埋め込みになる', async () => {
      const html = await render('https://twitter.com/user/status/1234567890');
      assert.match(html, /<div class="block-link block-link-tweet">/);
    });

    test('YouTube の URL は youtube の埋め込みになる', async () => {
      const html = await render('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
      assert.match(html, /<div class="block-link block-link-youtube">/);
      assert.match(html, /https:\/\/www\.youtube\.com\/embed\/dQw4w9WgXcQ/);
    });

    test('embed=1 付きの StackBlitz の URL は stackblitz の埋め込みになる', async () => {
      const html = await render('https://stackblitz.com/edit/example?embed=1');
      assert.match(html, /<div class="block-link block-link-stackblitz">/);
    });

    test('Google スライドの URL は google-slides の埋め込みになる', async () => {
      const html = await render('https://docs.google.com/presentation/d/abc123/pub');
      assert.match(html, /<div class="block-link block-link-google-slides">/);
    });

    test('それ以外の URL は default の埋め込みになる', async () => {
      const html = await render('https://example.com/page');
      assert.match(html, /<div class="block-link block-link-default">/);
      assert.match(html, /\/embed\?url=https:\/\/example\.com\/page/);
    });

    test('リンクの文字列が URL と違うときは埋め込みにしない', async () => {
      const html = await render('[説明](https://example.com/page)');
      assert.doesNotMatch(html, /block-link/);
      assert.match(html, /<a href="https:\/\/example\.com\/page">説明<\/a>/);
    });
  });

  describe('コードブロック', () => {
    test('通常の言語は shiki の github-light で色付けされる', async () => {
      const html = await render('```ts\nconst a = 1;\n```');
      assert.match(html, /class="astro-code github-light"/);
    });
  });
});
