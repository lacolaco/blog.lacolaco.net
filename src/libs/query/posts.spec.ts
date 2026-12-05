import { describe, it, expect } from 'vitest';
import { queryAdjacentPosts, attachTranslations, buildListPagePosts, sortNewestFirst } from './posts';
import { assertUniqueSlugs, deduplicatePosts, getPostIdentity } from '../post/identity';
import type { CollectionEntry } from 'astro:content';

function postData(slug: string, createdTime: Date) {
  return {
    slug,
    title: `Test Post ${slug}`,
    created_time: createdTime,
    last_edited_time: createdTime,
    tags: [],
    published: true,
  };
}

function createMockPost(slug: string, createdTime: Date, id = `${slug}.md`): CollectionEntry<'posts'> {
  const collection = 'posts';
  const data = postData(slug, createdTime);
  return { id, collection, data: { ...data, ...getPostIdentity({ collection, data }) } };
}

function createMockEnPost(slug: string, createdTime: Date): CollectionEntry<'postsEn'> {
  const collection = 'postsEn';
  const data = postData(slug, createdTime);
  return {
    id: `${slug}.en.md`,
    collection,
    data: { ...data, ...getPostIdentity({ collection, data }), title: `${data.title} (EN)` },
  };
}

describe('sortNewestFirst', () => {
  it('新しい順に並べ、同じ時刻の記事は取得順に依らず slug の昇順にする', () => {
    const sameTime = new Date('2023-01-02');
    const posts = [
      createMockPost('b', sameTime),
      createMockPost('old', new Date('2023-01-01')),
      createMockPost('a', sameTime),
      createMockPost('new', new Date('2023-01-03')),
    ];

    expect(sortNewestFirst(posts).map((post) => post.data.slug)).toEqual(['new', 'a', 'b', 'old']);
    expect(sortNewestFirst([...posts].reverse()).map((post) => post.data.slug)).toEqual(['new', 'a', 'b', 'old']);
  });
});

describe('queryAdjacentPosts', () => {
  it('時系列順に前後の記事を正しく取得できる', () => {
    const posts = [
      createMockPost('post-1', new Date('2023-01-01')),
      createMockPost('post-2', new Date('2023-01-02')),
      createMockPost('post-3', new Date('2023-01-03')),
    ];

    const result = queryAdjacentPosts(posts, posts[1]);

    expect(result.prev).not.toBeNull();
    expect(result.prev?.data.slug).toBe('post-1');
    expect(result.next).not.toBeNull();
    expect(result.next?.data.slug).toBe('post-3');
  });

  it('最初の記事の場合、prevがnullになる', () => {
    const posts = [
      createMockPost('post-1', new Date('2023-01-01')),
      createMockPost('post-2', new Date('2023-01-02')),
      createMockPost('post-3', new Date('2023-01-03')),
    ];

    const result = queryAdjacentPosts(posts, posts[0]);

    expect(result.prev).toBeNull();
    expect(result.next).not.toBeNull();
    expect(result.next?.data.slug).toBe('post-2');
  });

  it('最後の記事の場合、nextがnullになる', () => {
    const posts = [
      createMockPost('post-1', new Date('2023-01-01')),
      createMockPost('post-2', new Date('2023-01-02')),
      createMockPost('post-3', new Date('2023-01-03')),
    ];

    const result = queryAdjacentPosts(posts, posts[2]);

    expect(result.prev).not.toBeNull();
    expect(result.prev?.data.slug).toBe('post-2');
    expect(result.next).toBeNull();
  });

  it('記事が1つしかない場合、両方nullになる', () => {
    const posts = [createMockPost('post-1', new Date('2023-01-01'))];

    const result = queryAdjacentPosts(posts, posts[0]);

    expect(result.prev).toBeNull();
    expect(result.next).toBeNull();
  });

  it('集合に含まれない記事の場合、両方nullになる', () => {
    const posts = [createMockPost('post-1', new Date('2023-01-01')), createMockPost('post-2', new Date('2023-01-02'))];
    const current = createMockPost('non-existent', new Date('2023-01-03'));

    const result = queryAdjacentPosts(posts, current);

    expect(result.prev).toBeNull();
    expect(result.next).toBeNull();
  });

  it('ロケールが異なる記事は隣接記事に含まれない', () => {
    const posts: Array<CollectionEntry<'posts' | 'postsEn'>> = [
      createMockPost('post-1', new Date('2023-01-01')),
      createMockEnPost('post-2', new Date('2023-01-02')),
      createMockPost('post-3', new Date('2023-01-03')),
    ];

    const result = queryAdjacentPosts(posts, posts[0]);

    // ja 記事の隣接記事は ja のみ。間にある en 記事は飛ばされる
    expect(result.prev).toBeNull();
    expect(result.next?.data.slug).toBe('post-3');
    expect(result.next?.data.locale).toBe('ja');
  });

  it('時系列順（古い順）に正しくソートされる', () => {
    const posts = [
      createMockPost('post-3', new Date('2023-01-03')),
      createMockPost('post-1', new Date('2023-01-01')),
      createMockPost('post-2', new Date('2023-01-02')),
    ];

    const result = queryAdjacentPosts(posts, posts[2]);

    // ソート後、post-1 → post-2 → post-3 となる
    expect(result.prev?.data.slug).toBe('post-1');
    expect(result.next?.data.slug).toBe('post-3');
  });

  it('空の配列の場合、両方nullになる', () => {
    const posts: Array<CollectionEntry<'posts'>> = [];

    const result = queryAdjacentPosts(posts, createMockPost('post-1', new Date('2023-01-01')));

    expect(result.prev).toBeNull();
    expect(result.next).toBeNull();
  });

  it('ja 記事の隣接記事に自分の翻訳版が現れない', () => {
    // 翻訳版は ja とほぼ同じ created_time を持つため、locale を混ぜると必ず隣に並ぶ
    const jaPost = createMockPost('post-1', new Date('2023-01-01'));
    const posts: Array<CollectionEntry<'posts' | 'postsEn'>> = [
      createMockPost('post-0', new Date('2022-12-30')),
      jaPost,
      createMockEnPost('post-1', new Date('2023-01-01')),
      createMockPost('post-2', new Date('2023-01-03')),
    ];

    const result = queryAdjacentPosts(posts, jaPost);

    expect(result.prev?.data.slug).toBe('post-0');
    expect(result.next?.data.slug).toBe('post-2');
    expect(result.next?.data.locale).toBe('ja');
  });

  it('翻訳版の created_time が ja より前でも prev に現れない', () => {
    const jaPost = createMockPost('post-1', new Date('2023-01-02'));
    const posts: Array<CollectionEntry<'posts' | 'postsEn'>> = [
      createMockPost('post-0', new Date('2022-12-30')),
      createMockEnPost('post-1', new Date('2023-01-01')),
      jaPost,
    ];

    const result = queryAdjacentPosts(posts, jaPost);

    expect(result.prev?.data.slug).toBe('post-0');
    expect(result.prev?.data.locale).toBe('ja');
  });

  it('同 locale で slug が衝突していても現在の記事を id で特定する', () => {
    // dev では draft を含む全件が渡るため (queryAvailablePosts)、
    // 下書きが公開済みの記事と slug 衝突しうる
    const draft = createMockPost('foo', new Date('2023-01-02'), 'article-foo-draft');
    const published = createMockPost('foo', new Date('2023-01-04'), 'article-foo-published');
    const posts = [
      createMockPost('post-1', new Date('2023-01-01')),
      draft,
      published,
      createMockPost('post-2', new Date('2023-01-05')),
    ];

    const result = queryAdjacentPosts(posts, published);

    expect(result.prev?.id).toBe('article-foo-draft');
    expect(result.next?.data.slug).toBe('post-2');
  });

  it('en 記事の隣接記事は en 記事から選ばれる', () => {
    // 同 slug の ja 記事が先に見つかって位置がずれる回帰を防ぐ
    const enPost = createMockEnPost('post-2', new Date('2023-01-02'));
    const posts: Array<CollectionEntry<'posts' | 'postsEn'>> = [
      createMockPost('post-1', new Date('2023-01-01')),
      createMockEnPost('post-1', new Date('2023-01-01')),
      createMockPost('post-2', new Date('2023-01-02')),
      enPost,
      createMockPost('post-3', new Date('2023-01-03')),
      createMockEnPost('post-3', new Date('2023-01-03')),
    ];

    const result = queryAdjacentPosts(posts, enPost);

    expect(result.prev?.data.slug).toBe('post-1');
    expect(result.prev?.data.locale).toBe('en');
    expect(result.next?.data.slug).toBe('post-3');
    expect(result.next?.data.locale).toBe('en');
  });
});

describe('deduplicatePosts', () => {
  it('同じslugを持つ日本語版と英語版がある場合、日本語版のみが残る', () => {
    const posts = [
      createMockPost('post-1', new Date('2023-01-01')),
      createMockEnPost('post-1', new Date('2023-01-01')),
    ];

    const result = deduplicatePosts(posts);

    expect(result).toHaveLength(1);
    expect(result[0].data.locale).toBe('ja');
    expect(result[0].data.slug).toBe('post-1');
  });

  it('英語版のみの投稿は残る', () => {
    const posts = [
      createMockPost('post-1', new Date('2023-01-01')),
      createMockEnPost('post-2', new Date('2023-01-02')),
    ];

    const result = deduplicatePosts(posts);

    expect(result).toHaveLength(2);
    expect(result.find((p) => p.data.slug === 'post-1')?.data.locale).toBe('ja');
    expect(result.find((p) => p.data.slug === 'post-2')?.data.locale).toBe('en');
  });

  it('日本語版のみの投稿は残る', () => {
    const posts = [createMockPost('post-1', new Date('2023-01-01')), createMockPost('post-2', new Date('2023-01-02'))];

    const result = deduplicatePosts(posts);

    expect(result).toHaveLength(2);
    expect(result[0].data.locale).toBe('ja');
    expect(result[1].data.locale).toBe('ja');
  });

  it('複数の記事で日英両方がある場合、それぞれ日本語版のみが残る', () => {
    const posts = [
      createMockPost('post-1', new Date('2023-01-01')),
      createMockEnPost('post-1', new Date('2023-01-01')),
      createMockPost('post-2', new Date('2023-01-02')),
      createMockEnPost('post-2', new Date('2023-01-02')),
      createMockPost('post-3', new Date('2023-01-03')),
    ];

    const result = deduplicatePosts(posts);

    expect(result).toHaveLength(3);
    expect(result.every((p) => p.data.locale === 'ja')).toBe(true);
  });

  it('空の配列の場合、空の配列が返る', () => {
    const posts: Array<CollectionEntry<'posts' | 'postsEn'>> = [];

    const result = deduplicatePosts(posts);

    expect(result).toHaveLength(0);
  });

  it('重複がない場合、全ての投稿が残る', () => {
    const posts = [
      createMockPost('post-1', new Date('2023-01-01')),
      createMockPost('post-2', new Date('2023-01-02')),
      createMockEnPost('post-3', new Date('2023-01-03')),
    ];

    const result = deduplicatePosts(posts);

    expect(result).toHaveLength(3);
  });

  it('重複除外時に元の配列の順序を維持する', () => {
    const posts = [
      createMockPost('post-3', new Date('2023-01-03')),
      createMockEnPost('post-3', new Date('2023-01-03')),
      createMockPost('post-2', new Date('2023-01-02')),
      createMockPost('post-1', new Date('2023-01-01')),
      createMockEnPost('post-1', new Date('2023-01-01')),
    ];

    const result = deduplicatePosts(posts);

    // 元の配列の順序（post-3, post-2, post-1）が維持されることを確認
    expect(result).toHaveLength(3);
    expect(result[0].data.slug).toBe('post-3');
    expect(result[1].data.slug).toBe('post-2');
    expect(result[2].data.slug).toBe('post-1');
    expect(result.every((p) => p.data.locale === 'ja')).toBe(true);
  });
});

describe('attachTranslations', () => {
  it('ja 記事に対応する en 記事があれば translations.en に title/href を attach', () => {
    const jaPosts = [createMockPost('post-1', new Date('2023-01-01'))];
    const enPosts = [createMockEnPost('post-1', new Date('2023-01-01'))];

    const result = attachTranslations(jaPosts, enPosts);

    expect(result).toHaveLength(1);
    expect(result[0].translations.en).toEqual({
      title: 'Test Post post-1 (EN)',
      href: '/posts/post-1.en',
    });
  });

  it('対応する en 記事がなければ translations は空オブジェクト', () => {
    const jaPosts = [createMockPost('post-1', new Date('2023-01-01'))];
    const enPosts: Array<CollectionEntry<'postsEn'>> = [];

    const result = attachTranslations(jaPosts, enPosts);

    expect(result).toHaveLength(1);
    expect(result[0].translations).toEqual({});
  });

  it('en 記事自体には translations は attach しない (en が canonical の場合は swap 対象外)', () => {
    const enOnly = [createMockEnPost('post-1', new Date('2023-01-01'))];
    const enPosts = [createMockEnPost('post-1', new Date('2023-01-01'))];

    const result = attachTranslations(enOnly, enPosts);

    expect(result[0].translations).toEqual({});
  });

  it('元 posts の順序を維持する', () => {
    const jaPosts = [
      createMockPost('post-1', new Date('2023-01-01')),
      createMockPost('post-2', new Date('2023-01-02')),
      createMockPost('post-3', new Date('2023-01-03')),
    ];
    const enPosts = [createMockEnPost('post-2', new Date('2023-01-02'))];

    const result = attachTranslations(jaPosts, enPosts);

    expect(result.map((r) => r.post.data.slug)).toEqual(['post-1', 'post-2', 'post-3']);
    expect(result[0].translations).toEqual({});
    expect(result[1].translations.en).toBeDefined();
    expect(result[2].translations).toEqual({});
  });
});

describe('assertUniqueSlugs', () => {
  it('空配列は何も throw しない', () => {
    expect(() => assertUniqueSlugs([])).not.toThrow();
  });

  it('locale 内で slug が全て異なれば throw しない', () => {
    const posts: Array<CollectionEntry<'posts' | 'postsEn'>> = [
      createMockPost('post-1', new Date('2023-01-01')),
      createMockPost('post-2', new Date('2023-01-02')),
      createMockPost('post-3', new Date('2023-01-03')),
    ];
    expect(() => assertUniqueSlugs(posts)).not.toThrow();
  });

  it('同じ slug でも locale が異なれば throw しない (ja/en の i18n pair は正常)', () => {
    const posts: Array<CollectionEntry<'posts' | 'postsEn'>> = [
      createMockPost('post-1', new Date('2023-01-01')),
      createMockEnPost('post-1', new Date('2023-01-01')),
    ];
    expect(() => assertUniqueSlugs(posts)).not.toThrow();
  });

  it('同 locale (ja) で slug 重複があると throw する (公開済みの記事と別の記事の衝突を検知)', () => {
    const posts: Array<CollectionEntry<'posts' | 'postsEn'>> = [
      createMockPost('dup', new Date('2023-01-01'), 'article-dup-published'),
      createMockPost('dup', new Date('2023-01-02'), 'article-dup-draft'),
    ];
    expect(() => assertUniqueSlugs(posts)).toThrow(/dup/);
  });

  it('throw 時のメッセージに衝突 entry の id が両方含まれる', () => {
    const posts: Array<CollectionEntry<'posts' | 'postsEn'>> = [
      createMockPost('foo', new Date('2023-01-01'), 'article-foo-published'),
      createMockPost('foo', new Date('2023-01-02'), 'article-foo-draft'),
    ];
    try {
      assertUniqueSlugs(posts);
      throw new Error('expected to throw');
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      expect(message).toContain('article-foo-published');
      expect(message).toContain('article-foo-draft');
    }
  });

  it('en collection 内で slug 重複があれば throw する', () => {
    const en1 = createMockEnPost('shared', new Date('2023-01-01'));
    const en2 = createMockEnPost('shared', new Date('2023-01-02'));
    expect(() => assertUniqueSlugs([en1, en2])).toThrow(/shared/);
  });
});

describe('buildListPagePosts', () => {
  it('ja/en 両エントリのスラッグは ja に集約され translations.en が付く', () => {
    const allPosts: Array<CollectionEntry<'posts' | 'postsEn'>> = [
      createMockPost('post-1', new Date('2023-01-01')),
      createMockEnPost('post-1', new Date('2023-01-01')),
    ];

    const result = buildListPagePosts(allPosts);

    expect(result).toHaveLength(1);
    expect(result[0].post.data.locale).toBe('ja');
    expect(result[0].translations.en).toEqual({
      title: 'Test Post post-1 (EN)',
      href: '/posts/post-1.en',
    });
  });

  it('ja のみのエントリは translations が空', () => {
    const allPosts: Array<CollectionEntry<'posts' | 'postsEn'>> = [createMockPost('post-1', new Date('2023-01-01'))];

    const result = buildListPagePosts(allPosts);

    expect(result).toHaveLength(1);
    expect(result[0].translations).toEqual({});
  });

  it('en のみのエントリ (ja なし) は en が canonical となり translations は空', () => {
    const allPosts: Array<CollectionEntry<'posts' | 'postsEn'>> = [createMockEnPost('post-1', new Date('2023-01-01'))];

    const result = buildListPagePosts(allPosts);

    expect(result).toHaveLength(1);
    expect(result[0].post.data.locale).toBe('en');
    expect(result[0].translations).toEqual({});
  });

  it('混在: ja+en 重複 / ja のみ / en のみ をそれぞれ正しく扱う', () => {
    const allPosts: Array<CollectionEntry<'posts' | 'postsEn'>> = [
      createMockPost('post-1', new Date('2023-01-01')),
      createMockEnPost('post-1', new Date('2023-01-01')),
      createMockPost('post-2', new Date('2023-01-02')),
      createMockEnPost('post-3', new Date('2023-01-03')),
    ];

    const result = buildListPagePosts(allPosts);

    expect(result).toHaveLength(3);
    const bySlug = new Map(result.map((r) => [r.post.data.slug, r]));
    expect(bySlug.get('post-1')?.post.data.locale).toBe('ja');
    expect(bySlug.get('post-1')?.translations.en).toBeDefined();
    expect(bySlug.get('post-2')?.post.data.locale).toBe('ja');
    expect(bySlug.get('post-2')?.translations).toEqual({});
    expect(bySlug.get('post-3')?.post.data.locale).toBe('en');
    expect(bySlug.get('post-3')?.translations).toEqual({});
  });
});
