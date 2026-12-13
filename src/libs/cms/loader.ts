import type { Loader } from 'astro/loaders';
import type { CmsMedia, CmsPost } from './client';
import { stringifyMediaFrontmatter } from './media-frontmatter';

type Locale = 'ja' | 'en';

interface SourceEntry {
  id: string;
  frontmatter: Record<string, unknown>;
  markdown: string;
  media: readonly CmsMedia[];
}

// ja の記事は ja の原稿、en のコレクションは英語の原稿と ja の記事の翻訳。
// 翻訳は ja の原稿と同じ画像 URL を使うので、寸法も ja の記事の media を引き継ぐ。
// 翻訳の canonical_url は ja の原稿 (Zenn など外部のホストを指しうる) から複製された値なので入れない。
// id は article_id。slug が衝突した別の記事が黙って上書きされず、queryAvailablePosts が検出できる
function entriesFor(posts: readonly CmsPost[], locale: Locale): SourceEntry[] {
  const entries: SourceEntry[] = [];
  for (const post of posts) {
    if (post.frontmatter.locale === locale) {
      entries.push({
        id: post.article_id,
        frontmatter: post.frontmatter,
        markdown: post.markdown.trim(),
        media: post.media,
      });
    }
    if (locale === 'en' && post.frontmatter.locale === 'ja' && post.translation) {
      const frontmatter = { ...post.translation.frontmatter };
      delete frontmatter.canonical_url;
      entries.push({
        id: post.article_id,
        frontmatter,
        markdown: post.translation.markdown.trim(),
        media: post.media,
      });
    }
  }
  return entries;
}

/**
 * posts (ja) と postsEn (en) の 2 つのローダー。取得は 2 つで共有する。
 * 同じローダーが再び呼ばれたら新しい読み込みとみなして取り直す (dev の再同期で取り下げが反映される)
 */
export function createPostLoaders(fetchPosts: () => Promise<CmsPost[]>): Record<Locale, Loader> {
  let current: { promise: Promise<CmsPost[]>; takenBy: Set<Locale> } | undefined;

  function take(locale: Locale): Promise<CmsPost[]> {
    if (!current || current.takenBy.has(locale)) {
      current = { promise: fetchPosts(), takenBy: new Set() };
    }
    current.takenBy.add(locale);
    return current.promise;
  }

  function createLoader(locale: Locale): Loader {
    return {
      name: `cms-posts-${locale}`,
      load: async (context) => {
        const posts = await take(locale);
        // 取り下げられた記事を残さないため、書き込み前に空にする
        context.store.clear();
        for (const entry of entriesFor(posts, locale)) {
          const data = await context.parseData({ id: entry.id, data: entry.frontmatter });
          const rendered = await context.renderMarkdown(stringifyMediaFrontmatter(entry.markdown, entry.media));
          context.store.set({
            id: entry.id,
            data,
            body: entry.markdown,
            rendered,
            digest: context.generateDigest({
              frontmatter: entry.frontmatter,
              markdown: entry.markdown,
              media: entry.media,
            }),
          });
        }
      },
    };
  }

  return { ja: createLoader('ja'), en: createLoader('en') };
}
