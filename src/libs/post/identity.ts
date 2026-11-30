import type { Locale } from './schema';

const collectionLocales = { posts: 'ja', postsEn: 'en' } as const satisfies Record<string, Locale>;
const englishSuffix = '.en';

type Collection = keyof typeof collectionLocales;
type IdentityEntry = { collection: Collection; data: { slug: string } };
type CollectionForLocale<L extends Locale> = {
  [C in Collection]: (typeof collectionLocales)[C] extends L ? C : never;
}[Collection];

export type PostIdentity<L extends Locale = Locale> = { slug: string; locale: L };

export function getPostIdentity<C extends Collection>(entry: {
  collection: C;
  data: IdentityEntry['data'];
}): PostIdentity<(typeof collectionLocales)[C]> {
  return { slug: entry.data.slug, locale: collectionLocales[entry.collection] };
}

// URL に埋める slug の表記はここで一度だけ決める。
function slugSegment({ slug, locale }: PostIdentity): string {
  return `${encodeURIComponent(slug)}${locale === 'en' ? englishSuffix : ''}`;
}

export function getRelativePostUrl(identity: PostIdentity): string {
  return `/posts/${slugSegment(identity)}`;
}

export function getOgImagePath(identity: PostIdentity): string {
  return `/og/${slugSegment(identity)}.png`;
}

// Astro が .png を除いたルートパラメータを渡す。
export function parseOgImageSlug(param: string): PostIdentity {
  return param.endsWith(englishSuffix)
    ? { slug: param.slice(0, -englishSuffix.length), locale: 'en' }
    : { slug: param, locale: 'ja' };
}

export function postsForLocale<P extends IdentityEntry, L extends Locale>(
  posts: readonly P[],
  locale: L,
): Array<P & { collection: CollectionForLocale<L> }> {
  return posts.filter(
    (post): post is P & { collection: CollectionForLocale<L> } => getPostIdentity(post).locale === locale,
  );
}

export function deduplicatePosts<P extends IdentityEntry>(posts: readonly P[]): P[] {
  const bySlug = new Map<string, { post: P; locale: Locale }>();
  for (const post of posts) {
    const { slug, locale } = getPostIdentity(post);
    const existing = bySlug.get(slug);
    // 同じ slug の最初の位置を保ち、英語版より最初の日本語版を優先する。
    if (!existing || (locale === 'ja' && existing.locale === 'en')) {
      bySlug.set(slug, { post, locale });
    }
  }
  return Array.from(bySlug.values(), ({ post }) => post);
}

export function assertUniqueSlugs(entries: readonly (IdentityEntry & { id: string })[]): void {
  const seen = new Map<string, string>();
  for (const entry of entries) {
    const { slug, locale } = getPostIdentity(entry);
    const key = `${locale}:${slug}`;
    const existing = seen.get(key);
    if (existing !== undefined) {
      throw new Error(
        `Duplicate post slug "${slug}" in locale "${locale}":\n` +
          `  - ${existing}\n` +
          `  - ${entry.id}\n` +
          `URL は frontmatter.slug 由来のため、同 locale 内では一意である必要があります。`,
      );
    }
    seen.set(key, entry.id);
  }
}
