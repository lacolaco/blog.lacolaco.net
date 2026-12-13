import { parse, stringify } from 'yaml';
import type { CmsPost, CmsProperties } from './client';
import { mediaFrontmatterImages, MEDIA_FRONTMATTER_KEY } from './media-frontmatter';
import { postSources, type PostSource } from './sources';

/** CMS の公開済みの内容を置くディレクトリ (リポジトリのルートから)。tools/cms-sync が書き、ビルドが読む */
export const CMS_CONTENT_DIR = 'content/cms';

/** コレクションごとの記事のディレクトリ (CMS_CONTENT_DIR から)。ファイル名は `<article_id>.md` */
export const POSTS_DIRS = { ja: 'posts', en: 'posts-en' } as const;

/** タグとチャンネルの定義のファイル (CMS_CONTENT_DIR から) */
export const PROPERTIES_FILE = 'properties.json';

export interface ContentFile {
  /** CMS_CONTENT_DIR からのパス */
  path: string;
  content: string;
}

export interface PostFile {
  locale: PostSource['locale'];
  frontmatter: Record<string, unknown>;
  markdown: string;
}

// 文字列はすべて引用符で囲む。日付の形の文字列を YAML の読み手が Date にしないようにするため
const stringifyFrontmatter = (value: Record<string, unknown>) =>
  stringify(value, { defaultStringType: 'QUOTE_DOUBLE', defaultKeyType: 'PLAIN', lineWidth: 0 });

function postFile({ frontmatter, markdown, media }: PostSource): string {
  const images = mediaFrontmatterImages(media);
  return `---\n${stringifyFrontmatter({ ...frontmatter, [MEDIA_FRONTMATTER_KEY]: images })}---\n${markdown.trim()}\n`;
}

/** CMS の記事と定義から、リポジトリに置くファイルを返す。記事の選び方は postSources の規則に従う */
export function contentFiles(posts: readonly CmsPost[], properties: CmsProperties): ContentFile[] {
  const files = posts.flatMap((post) =>
    postSources(post).map((source) => ({
      path: `${POSTS_DIRS[source.locale]}/${post.article_id}.md`,
      content: postFile(source),
    })),
  );
  files.push({ path: PROPERTIES_FILE, content: `${JSON.stringify(properties, null, 2)}\n` });
  return files;
}

const FRONTMATTER = /^---\n([\s\S]*?\n)?---\n/;

/** contentFiles が書いた記事のファイルを読む */
export function parsePostFile(locale: PostSource['locale'], content: string): PostFile {
  const match = FRONTMATTER.exec(content);
  if (!match) throw new Error('記事のファイルに frontmatter が無い');
  return {
    locale,
    frontmatter: (parse(match[1] ?? '') ?? {}) as Record<string, unknown>,
    markdown: content.slice(match[0].length).trim(),
  };
}
