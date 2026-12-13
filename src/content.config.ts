import { PostFrontmatter } from './libs/post/schema';
import { defineCollection } from 'astro:content';
import { getCmsClient } from './libs/cms/client';
import { createPostLoaders } from './libs/cms/loader';

// 記事は CMS の Content API から取る (src/libs/cms)。posts は ja の原稿、postsEn は英語の原稿と ja の記事の翻訳。
// URL は frontmatter.slug 由来で、slug 重複は queryAvailablePosts が実行時にガードする。
const loaders = createPostLoaders(() => getCmsClient().fetchPosts());

const posts = defineCollection({
  loader: loaders.ja,
  // locale の唯一の出所は collection (src/libs/post/identity.ts が導出する)。frontmatter.locale も collection に合わせて上書きする。
  schema: PostFrontmatter.transform((data) => ({ ...data, locale: 'ja' as const })),
});

const postsEn = defineCollection({
  loader: loaders.en,
  schema: PostFrontmatter.transform((data) => ({ ...data, locale: 'en' as const })),
});

export const collections = { posts, postsEn };
