import type { CmsMedia } from './client';

/** CMS が記事の画像を配信するオリジン */
export const MEDIA_ORIGIN = 'https://media.lacolaco.net';

// 画像の寸法は記事のファイルの frontmatter のこのキーで運ぶ。
// tools/rehype-image-cdn が file.data.astro.frontmatter から読む
export const MEDIA_FRONTMATTER_KEY = 'cmsImages';

export interface MediaFrontmatterImage {
  url: string;
  width?: number;
  height?: number;
}

export function mediaFrontmatterImages(media: readonly CmsMedia[]): MediaFrontmatterImage[] {
  return media
    .filter((item) => item.kind === 'image')
    .map(({ url, width, height }) => ({ url, ...(width && height ? { width, height } : {}) }));
}
