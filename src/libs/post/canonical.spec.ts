import { describe, expect, it } from 'vitest';
import { resolveCanonicalUrl } from './canonical';
import { getPostIdentity } from './identity';

const site = 'https://blog.lacolaco.net';

describe('resolveCanonicalUrl', () => {
  it.each([
    {
      name: '英語と zenn.dev: 自身の URL にする',
      collection: 'postsEn' as const,
      canonicalUrl: 'https://zenn.dev/lacolaco/articles/foo',
      expected: 'https://blog.lacolaco.net/posts/foo.en/',
    },
    {
      name: '英語と未設定: 自身の URL にする',
      collection: 'postsEn' as const,
      canonicalUrl: undefined,
      expected: 'https://blog.lacolaco.net/posts/foo.en/',
    },
    {
      name: '日本語と zenn.dev: canonical_url をそのまま使う',
      collection: 'posts' as const,
      canonicalUrl: 'https://zenn.dev/lacolaco/articles/foo',
      expected: 'https://zenn.dev/lacolaco/articles/foo',
    },
    {
      name: '日本語と未設定: 出さない',
      collection: 'posts' as const,
      canonicalUrl: undefined,
      expected: undefined,
    },
    {
      name: '日本語とはてなブログ: canonical_url をそのまま使う',
      collection: 'posts' as const,
      canonicalUrl: 'https://lacolaco.hatenablog.com/entry/foo',
      expected: 'https://lacolaco.hatenablog.com/entry/foo',
    },
  ])('$name', ({ collection, canonicalUrl, expected }) => {
    const identity = getPostIdentity({ collection, data: { slug: 'foo' } });
    expect(resolveCanonicalUrl({ ...identity, canonicalUrl, site })).toBe(expected);
  });
});
