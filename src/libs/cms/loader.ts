import type { Loader } from 'astro/loaders';
import type { CmsMedia, CmsPost } from './client';
import { stringifyMediaFrontmatter } from './media-frontmatter';
import { postSources } from './sources';

type Locale = 'ja' | 'en';

interface SourceEntry {
  id: string;
  frontmatter: Record<string, unknown>;
  markdown: string;
  media: readonly CmsMedia[];
}

// ja の記事は ja の原稿、en のコレクションは英語の原稿と ja の記事の英語版 (postSources の規則)。
// 画像の寸法は原稿ごとの media を使う。
// id は article_id (ja の記事の英語版は ja の記事の article_id)。slug が衝突した別の記事が黙って上書きされず、queryAvailablePosts が検出できる
function entriesFor(posts: readonly CmsPost[], locale: Locale): SourceEntry[] {
  return posts.flatMap((post) =>
    postSources(post)
      .filter((source) => source.locale === locale)
      .map((source) => ({
        id: post.article_id,
        frontmatter: source.frontmatter,
        markdown: source.markdown.trim(),
        media: source.media,
      })),
  );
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
        const ids = new Set<string>();
        for (const entry of entriesFor(posts, locale)) {
          ids.add(entry.id);
          const digest = context.generateDigest({
            frontmatter: entry.frontmatter,
            markdown: entry.markdown,
            media: entry.media,
          });
          // 内容が変わらない記事は前回の描画を使い回す (glob ローダーと同じ)
          if (context.store.get(entry.id)?.digest === digest) continue;
          const data = await context.parseData({ id: entry.id, data: entry.frontmatter });
          const rendered = await context.renderMarkdown(stringifyMediaFrontmatter(entry.markdown, entry.media));
          context.store.set({ id: entry.id, data, body: entry.markdown, rendered, digest });
        }
        // 取り下げられた記事を残さない
        for (const id of context.store.keys()) {
          if (!ids.has(id)) context.store.delete(id);
        }
      },
    };
  }

  return { ja: createLoader('ja'), en: createLoader('en') };
}
