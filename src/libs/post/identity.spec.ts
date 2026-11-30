import { describe, expect, it } from 'vitest';
import {
  assertUniqueSlugs,
  deduplicatePosts,
  getOgImagePath,
  getPostIdentity,
  getRelativePostUrl,
  parseOgImageSlug,
  postsForLocale,
} from './identity';

function entry(collection: 'posts' | 'postsEn', slug: string, id = `${collection}/${slug}.md`) {
  return { collection, id, data: { slug } };
}

describe('post identity', () => {
  it.each([
    { collection: 'posts' as const, locale: 'ja', suffix: '' },
    { collection: 'postsEn' as const, locale: 'en', suffix: '.en' },
  ])('derives $locale from $collection and builds its paths', ({ collection, locale, suffix }) => {
    const identity = getPostIdentity(entry(collection, 'post.v1_2~A'));
    expect(identity).toEqual({ slug: 'post.v1_2~A', locale });
    expect(getRelativePostUrl(identity)).toBe(`/posts/post.v1_2~A${suffix}`);
    const imagePath = getOgImagePath(identity);
    expect(imagePath).toBe(`/og/post.v1_2~A${suffix}.png`);
    expect(parseOgImageSlug(imagePath.slice('/og/'.length, -'.png'.length))).toEqual(identity);
  });

  it('encodes the slug as a single post URL segment', () => {
    const identity = getPostIdentity(entry('postsEn', '記事/a %'));
    expect(getRelativePostUrl(identity)).toBe('/posts/%E8%A8%98%E4%BA%8B%2Fa%20%25.en');
    expect(getOgImagePath(identity)).toBe('/og/%E8%A8%98%E4%BA%8B%2Fa%20%25.en.png');
  });

  it('selects only posts from the requested collection, in input order', () => {
    const en = entry('postsEn', 'shared');
    const ja = entry('posts', 'shared');
    const enOnly = entry('postsEn', 'en-only');
    const posts = [en, ja, enOnly];
    expect(postsForLocale(posts, 'ja')).toEqual([ja]);
    expect(postsForLocale(posts, 'en')).toEqual([en, enOnly]);
  });

  it('prefers the first Japanese entry at the first occurrence of the slug', () => {
    const en = entry('postsEn', 'shared');
    const enOnly = entry('postsEn', 'en-only');
    const ja = entry('posts', 'shared');
    const draft = entry('posts', 'shared', 'posts/draft.md');
    expect(deduplicatePosts([en, enOnly, ja, draft])).toEqual([ja, enOnly]);
  });

  it.each(['posts', 'postsEn'] as const)('rejects collisions in %s and names both entries', (collection) => {
    const first = entry(collection, 'shared', 'notion/posts/first.md');
    const second = entry(collection, 'shared', 'posts/second.md');
    expect(() => assertUniqueSlugs([first, second])).toThrow(
      /shared[\s\S]*notion\/posts\/first\.md[\s\S]*posts\/second\.md/,
    );
  });

  it('allows the same slug across locales', () => {
    expect(() => assertUniqueSlugs([entry('posts', 'shared'), entry('postsEn', 'shared')])).not.toThrow();
  });
});
