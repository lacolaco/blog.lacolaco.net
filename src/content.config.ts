import { PostFrontmatter } from './libs/post/schema';
import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { CMS_CONTENT_DIR, POSTS_DIRS } from './libs/cms/files';

// 記事は tools/cms-sync が CMS から content/cms に書いたファイルから読む。posts は ja の原稿、postsEn は英語の原稿と ja の記事の英語版。
// id はファイル名の article_id。URL は frontmatter.slug 由来で、slug 重複は queryAvailablePosts が実行時にガードする。
const postsLoader = (dir: string) =>
  glob({ pattern: '*.md', base: `${CMS_CONTENT_DIR}/${dir}`, generateId: ({ entry }) => entry.replace(/\.md$/, '') });

const posts = defineCollection({
  loader: postsLoader(POSTS_DIRS.ja),
  // locale の唯一の出所は collection (src/libs/post/identity.ts が導出する)。frontmatter.locale も collection に合わせて上書きする。
  schema: PostFrontmatter.transform((data) => ({ ...data, locale: 'ja' as const })),
});

const postsEn = defineCollection({
  loader: postsLoader(POSTS_DIRS.en),
  schema: PostFrontmatter.transform((data) => ({ ...data, locale: 'en' as const })),
});

export const collections = { posts, postsEn };
