import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { z } from 'zod';
import { resolveCanonicalUrl } from './canonical';
import { getPostIdentity } from './identity';

const site = 'https://blog.lacolaco.net';
const Frontmatter = z.object({ slug: z.string(), canonical_url: z.string().optional() });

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

function listEnglishPostFiles(dir: string): string[] {
  return readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith('.en.md'))
    .map((file) => join(dir, file));
}

describe('content の英語の記事', () => {
  const files = listEnglishPostFiles(join(process.cwd(), 'content'));

  it('英語の記事が1件以上ある', () => {
    expect(files.length).toBeGreaterThan(0);
  });

  it.each(files.map((file) => [file]))('%s の canonical が外部ホストを指さない', (file) => {
    const frontmatter = Frontmatter.parse(parse(readFileSync(file, 'utf8').split(/^---$/m)[1]) as unknown);
    const identity = getPostIdentity({ collection: 'postsEn', data: frontmatter });
    const canonical = resolveCanonicalUrl({
      ...identity,
      canonicalUrl: frontmatter.canonical_url,
      site,
    });
    expect(new URL(canonical!).host).toBe('blog.lacolaco.net');
  });
});
