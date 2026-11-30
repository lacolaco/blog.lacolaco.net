import { PostFrontmatter } from './libs/post/schema';
import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';

// content/ 配下を 2 系統 (notion/posts = sync 出力、posts = 直接執筆) で 1 collection に束ねる。
// id は 'notion/posts/<file>' / 'posts/<file>' で別物になるため Astro 側の id 衝突は起きないが、
// URL は frontmatter.slug 由来のため slug 重複は queryAvailablePosts で実行時にガードする。
//
// 再帰性は系統ごとに非対称: notion/posts は blog-contents sync が flat (`path.join(postsDir, filename)`)
// で書くため非再帰、posts は直接執筆者がサブディレクトリ整理する自由度を残すため再帰。
// `notion/posts/**` にすると tools/auto-translate/main.ts:listJaFiles (非再帰) との silent な
// 不整合が生じる (将来 notion/posts 配下に dir が現れたら content layer は拾い auto-translate はスキップ)。
const posts = defineCollection({
  loader: glob({
    pattern: ['notion/posts/*.md', 'posts/**/*.md', '!**/*.en.md'],
    base: 'content',
  }),
  // locale の唯一の出所は collection (src/libs/post/identity.ts が導出する)。frontmatter.locale も collection に合わせて上書きする。
  schema: PostFrontmatter.transform((data) => ({ ...data, locale: 'ja' as const })),
});

const postsEn = defineCollection({
  loader: glob({
    pattern: ['notion/posts/*.en.md', 'posts/**/*.en.md'],
    base: 'content',
  }),
  schema: PostFrontmatter.transform((data) => ({ ...data, locale: 'en' as const })),
});

export const collections = { posts, postsEn };
