import { describe, expect, it } from 'vitest';
import { buildPostFeed } from './feed';
import { getPostIdentity } from './identity';

function post(collection: 'posts' | 'postsEn', slug: string, tags = ['Web'], channels = ['Code']) {
  const identity = getPostIdentity({ collection, data: { slug } });
  return {
    collection,
    data: {
      ...identity,
      title: `${identity.locale} ${slug}`,
      tags,
      channels,
      created_time: new Date('2023-01-01T00:00:00Z'),
    },
    rendered: { html: '<p>Article body</p>' },
  };
}

const site = 'https://blog.lacolaco.net';

describe('buildPostFeed', () => {
  it('deduplicates before filtering and keeps the historical Japanese link for English-only posts', async () => {
    const posts = [post('postsEn', 'shared'), post('postsEn', 'en-only'), post('posts', 'shared', ['Other'])];
    const response = await buildPostFeed(posts, {
      scope: { kind: 'tag', name: 'Web' },
      locale: 'ja',
      mode: 'summary',
      site,
      origin: site,
    });
    const xml = await response.text();
    expect(xml).toContain('<title>Articles with #Web - lacolaco&apos;s marginalia</title>');
    expect(xml).toContain(`<link>${site}/tags/web/</link>`);
    expect(xml).toContain(`<link>${site}/posts/en-only/</link>`);
    expect(xml).toContain('<category>Code</category><category>Web</category>');
    expect(xml).not.toContain('shared');
    expect(xml).not.toContain('en-only.en');
    expect(xml).not.toContain('Article body');
  });

  it.each([
    { mode: 'summary' as const, limit: 20 },
    { mode: 'full' as const, limit: 10 },
  ])('keeps English channel feeds in order and applies the $mode limit', async ({ mode, limit }) => {
    const posts = [
      post('posts', 'ja-only'),
      post('postsEn', 'other-channel', [], ['Life']),
      ...Array.from({ length: 21 }, (_, i) => post('postsEn', `post-${i}`)),
    ];
    const response = await buildPostFeed(posts, {
      scope: { kind: 'channel', name: 'Code' },
      locale: 'en',
      mode,
      site,
      origin: site,
    });
    const xml = await response.text();
    expect(xml).toContain('<title>Code - lacolaco&apos;s marginalia</title>');
    expect(xml).toContain(`<link>${site}/channels/code/</link>`);
    expect([...xml.matchAll(/<link>[^<]+\/posts\/(post-\d+)\.en<\/link>/g)].map((match) => match[1])).toEqual(
      Array.from({ length: limit }, (_, i) => `post-${i}`),
    );
    expect(xml).not.toContain('ja-only');
    expect(xml).not.toContain('other-channel');
    expect(xml.includes('Article body')).toBe(mode === 'full');
  });

  it('uses the configured site for the all-posts feed', async () => {
    const response = await buildPostFeed([], {
      scope: { kind: 'all' },
      locale: 'ja',
      mode: 'summary',
      site,
      origin: 'https://preview.example',
    });
    const xml = await response.text();
    expect(xml).toContain('<title>lacolaco&apos;s marginalia</title>');
    expect(xml).toContain('<description>Reading and Developing</description>');
    expect(xml).toContain(`<link>${site}/</link>`);
    expect(xml).not.toContain('<item>');
  });
});
