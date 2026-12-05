import type { Element, Root } from 'hast';
import type { Plugin } from 'unified';
import { visit } from 'unist-util-visit';
import { MEDIA_FRONTMATTER_KEY, type MediaFrontmatterImage } from '../../src/libs/cms/media-frontmatter.ts';

const MEDIA_ORIGIN = 'https://media.lacolaco.net';
const SRCSET_WIDTHS = [480, 768, 1024, 1536];
const SIZES = '(min-width: 768px) 768px, calc(100vw - 32px)';
const RESIZABLE_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.webp']);

// markdown の src と media の url でエンコードが違っても引けるよう、URL として正規化したキーで持つ
function readImages(frontmatter: unknown): Map<string, MediaFrontmatterImage> {
  const images = (frontmatter as Record<string, unknown> | undefined)?.[MEDIA_FRONTMATTER_KEY];
  return new Map(
    Array.isArray(images) ? (images as MediaFrontmatterImage[]).map((image) => [new URL(image.url).href, image]) : [],
  );
}

// 記事の画像 (media.lacolaco.net) に、寸法 (CLS 防止) と Cloudflare Image Resizing の srcset を付ける。
// 寸法は loader が renderMarkdown に渡した frontmatter から、URL の一致で引く
const rehypeImageCdn: Plugin<[], Root> = () => {
  return (tree, file) => {
    const images = readImages((file.data as { astro?: { frontmatter?: unknown } }).astro?.frontmatter);
    visit(tree, 'element', (node: Element) => {
      if (node.tagName !== 'img') return;
      const src = node.properties.src;
      if (typeof src !== 'string' || !src.startsWith(`${MEDIA_ORIGIN}/`)) return;

      const image = images.get(new URL(src).href);
      if (image?.width && image.height) {
        node.properties.width = image.width;
        node.properties.height = image.height;
      }
      node.properties.loading ??= 'lazy';
      node.properties.decoding ??= 'async';

      const key = new URL(src).pathname;
      const extension = key.slice(key.lastIndexOf('.')).toLowerCase();
      // GIF はリサイズすると動かなくなる
      if (RESIZABLE_EXTENSIONS.has(extension)) {
        node.properties.srcSet = SRCSET_WIDTHS.map(
          (w) => `${MEDIA_ORIGIN}/cdn-cgi/image/width=${w},format=auto${key} ${w}w`,
        ).join(', ');
        node.properties.sizes = SIZES;
      }
    });
  };
};

export default rehypeImageCdn;
