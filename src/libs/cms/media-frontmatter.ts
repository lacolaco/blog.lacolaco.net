import { stringify } from 'yaml';
import type { CmsMedia } from './client';

/** CMS が記事の画像を配信するオリジン */
export const MEDIA_ORIGIN = 'https://media.lacolaco.net';

// renderMarkdown は frontmatter しかプラグインに渡せないため、画像の寸法はこのキーで運ぶ。
// tools/rehype-image-cdn が file.data.astro.frontmatter から読む
export const MEDIA_FRONTMATTER_KEY = 'cmsImages';

export interface MediaFrontmatterImage {
  url: string;
  width?: number;
  height?: number;
}

export function stringifyMediaFrontmatter(markdown: string, media: readonly CmsMedia[]): string {
  const images: MediaFrontmatterImage[] = media
    .filter((item) => item.kind === 'image')
    .map(({ url, width, height }) => ({ url, ...(width && height ? { width, height } : {}) }));
  return `---\n${stringify({ [MEDIA_FRONTMATTER_KEY]: images })}---\n${markdown}`;
}
