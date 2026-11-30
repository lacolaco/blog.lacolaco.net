import rss from '@astrojs/rss';
import { RSS_FULL_ITEMS_LIMIT, RSS_ITEMS_LIMIT, SITE_DESCRIPTION, SITE_TITLE } from '../../consts';
import { urlize } from '../strings';
import { deduplicatePosts, getPostIdentity, getRelativePostUrl, postsForLocale } from './identity';
import { buildRssCategories } from './rss-categories';
import type { Locale, PostFrontmatterOut } from './schema';

export type FeedScope = { kind: 'all' } | { kind: 'tag' | 'channel'; name: string };
export type FeedOptions = {
  scope: FeedScope;
  locale: Locale;
  mode: 'full' | 'summary';
  site: string;
  origin: string;
};

type FeedPost = Parameters<typeof getPostIdentity>[0] & {
  data: Pick<PostFrontmatterOut, 'slug' | 'title' | 'created_time' | 'channels' | 'tags'>;
  rendered?: { html: string };
};

export function buildPostFeed(
  posts: readonly FeedPost[],
  { scope, locale, mode, site, origin }: FeedOptions,
): Promise<Response> {
  const localePosts = locale === 'en' ? postsForLocale(posts, locale) : deduplicatePosts(posts);
  const full = mode === 'full';
  const limit = full ? RSS_FULL_ITEMS_LIMIT : RSS_ITEMS_LIMIT;

  let title = SITE_TITLE;
  let matchingPosts = localePosts;
  if (scope.kind === 'tag') {
    title = `Articles with #${scope.name} - ${SITE_TITLE}`;
    site = urlize(`${origin}/tags/${scope.name}`);
    matchingPosts = localePosts.filter(({ data }) => data.tags.includes(scope.name));
  } else if (scope.kind === 'channel') {
    title = `${scope.name} - ${SITE_TITLE}`;
    site = urlize(`${origin}/channels/${scope.name}`);
    matchingPosts = localePosts.filter(({ data }) => data.channels?.includes(scope.name));
  }

  return rss({
    title,
    description: SITE_DESCRIPTION,
    site,
    items: matchingPosts.slice(0, limit).map((post) => ({
      title: post.data.title,
      pubDate: post.data.created_time,
      // 日本語フィードでは英語版しかない記事にも従来どおり日本語の URL を使う。
      link: getRelativePostUrl({ slug: getPostIdentity(post).slug, locale }),
      categories: buildRssCategories(post.data),
      content: full ? post.rendered?.html : undefined,
    })),
  });
}
