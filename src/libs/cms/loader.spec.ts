import { describe, expect, it, vi } from 'vitest';
import type { LoaderContext } from 'astro/loaders';
import type { CmsPost } from './client';
import { createPostLoaders } from './loader';
import { MEDIA_FRONTMATTER_KEY } from './media-frontmatter';

const media = (key: string, extra: Partial<CmsPost['media'][number]> = {}): CmsPost['media'][number] => ({
  block_id: `block-${key}`,
  bytes: 1,
  content_type: 'image/png',
  key,
  kind: 'image',
  url: `https://media.lacolaco.net/${key}`,
  ...extra,
});

function post(articleId: string, slug: string, over: Partial<CmsPost> = {}): CmsPost {
  return {
    article_id: articleId,
    revision: 1,
    frontmatter: { slug, title: `${slug} ja`, locale: 'ja' },
    markdown: `# ${slug}`,
    media: [],
    english: null,
    translation: null,
    ...over,
  };
}

const jaWithTranslation = post('a-ja-en', 'both', {
  frontmatter: { slug: 'both', title: 'both ja', locale: 'ja', auto_translate: true },
  media: [media('x.png', { width: 640, height: 480 })],
  translation: {
    source_hash: 'h',
    frontmatter: { slug: 'both', title: 'both en', locale: 'en', auto_translated_from: 'h' },
    markdown: '# both en',
  },
});
const jaOnly = post('a-ja', 'ja-only');
const enOriginal = post('a-en', 'en-original', {
  frontmatter: { slug: 'en-original', title: 'en original', locale: 'en' },
  media: [media('y.png')],
});

interface Stored {
  id: string;
  data: Record<string, unknown>;
  body?: string;
  digest?: string;
  rendered?: unknown;
}

function createContext() {
  const entries = new Map<string, Stored>();
  const renderMarkdown = vi.fn(async (content: string) => ({ html: `<rendered>${content}</rendered>` }));
  const context = {
    store: {
      get: (id: string) => entries.get(id),
      delete: (id: string) => entries.delete(id),
      set: (entry: Stored) => {
        entries.set(entry.id, entry);
        return true;
      },
      keys: () => [...entries.keys()],
    },
    parseData: async ({ data }: { data: Record<string, unknown> }) => data,
    generateDigest: (value: unknown) => JSON.stringify(value),
    renderMarkdown,
  } as unknown as LoaderContext;
  return { context, entries, renderMarkdown };
}

describe('createPostLoaders', () => {
  it('英語の原稿に翻訳が付いていても、en のコレクションには原稿の 1 件だけを入れる', async () => {
    const enWithStrayTranslation = post('a-en-t', 'en-t', {
      frontmatter: { slug: 'en-t', title: 'original en', locale: 'en' },
      translation: {
        source_hash: 'h',
        frontmatter: { slug: 'en-t', title: 'stray translation', locale: 'en' },
        markdown: '# stray',
      },
    });
    const { en } = createPostLoaders(async () => [enWithStrayTranslation]);
    const { context, entries } = createContext();

    await en.load(context);

    expect(entries.get('a-en-t')?.data.title).toBe('original en');
  });

  it('ja のコレクションは ja の記事だけを article_id を id にして入れる', async () => {
    const { ja } = createPostLoaders(async () => [jaWithTranslation, jaOnly, enOriginal]);
    const { context, entries } = createContext();

    await ja.load(context);

    expect([...entries.keys()].sort()).toEqual(['a-ja', 'a-ja-en']);
    expect(entries.get('a-ja')?.body).toBe('# ja-only');
    expect(entries.get('a-ja')?.data.title).toBe('ja-only ja');
  });

  it('en のコレクションは en の原稿と、ja の記事の翻訳を入れる', async () => {
    const { en } = createPostLoaders(async () => [jaWithTranslation, jaOnly, enOriginal]);
    const { context, entries } = createContext();

    await en.load(context);

    expect([...entries.keys()].sort()).toEqual(['a-en', 'a-ja-en']);
    expect(entries.get('a-ja-en')?.data.title).toBe('both en');
    expect(entries.get('a-ja-en')?.body).toBe('# both en');
  });

  it('auto_translate の無い ja の記事は、翻訳が付いていても en のコレクションに入れない', async () => {
    const unflagged = post('a-unflagged', 'unflagged', {
      translation: {
        source_hash: 'h',
        frontmatter: { slug: 'unflagged', title: 'unflagged en', locale: 'en' },
        markdown: '# unflagged en',
      },
    });
    const { en } = createPostLoaders(async () => [unflagged]);
    const { context, entries } = createContext();

    await en.load(context);

    expect([...entries.keys()]).toEqual([]);
  });

  it('手書きの英語版のある ja の記事は、翻訳ではなく手書きの英語版をそのページの画像とともに en のコレクションに入れる', async () => {
    const withEnglish = post('a-hand', 'hand', {
      frontmatter: { slug: 'hand', title: 'hand ja', locale: 'ja', auto_translate: true },
      media: [media('ja.png')],
      english: {
        article_id: 'a-hand-en',
        revision: 2,
        frontmatter: { slug: 'hand', title: 'hand en', locale: 'en', canonical_url: 'https://example.com/hand' },
        markdown: '# hand en',
        media: [media('en.png', { width: 320, height: 240 })],
      },
      translation: {
        source_hash: 'h',
        frontmatter: { slug: 'hand', title: 'machine en', locale: 'en' },
        markdown: '# machine en',
      },
    });
    const { en } = createPostLoaders(async () => [withEnglish]);
    const { context, entries, renderMarkdown } = createContext();

    await en.load(context);

    expect([...entries.keys()]).toEqual(['a-hand']);
    expect(entries.get('a-hand')?.data).toEqual({
      slug: 'hand',
      title: 'hand en',
      locale: 'en',
      canonical_url: 'https://example.com/hand',
    });
    expect(entries.get('a-hand')?.body).toBe('# hand en');
    const rendered = renderMarkdown.mock.calls[0][0];
    expect(rendered).toContain('https://media.lacolaco.net/en.png');
    expect(rendered).not.toContain('https://media.lacolaco.net/ja.png');
  });

  it('auto_translate の無い ja の記事でも、手書きの英語版は en のコレクションに入れる', async () => {
    const withEnglish = post('a-hand', 'hand', {
      english: {
        article_id: 'a-hand-en',
        revision: 1,
        frontmatter: { slug: 'hand', title: 'hand en', locale: 'en' },
        markdown: '# hand en',
        media: [],
      },
    });
    const { en } = createPostLoaders(async () => [withEnglish]);
    const { context, entries } = createContext();

    await en.load(context);

    expect(entries.get('a-hand')?.data.title).toBe('hand en');
  });

  it('翻訳には ja の原稿から複製された canonical_url を入れない', async () => {
    const withCanonical = post('a-zenn', 'zenn', {
      frontmatter: {
        slug: 'zenn',
        title: 'zenn ja',
        locale: 'ja',
        auto_translate: true,
        canonical_url: 'https://zenn.dev/lacolaco/articles/zenn',
      },
      translation: {
        source_hash: 'h',
        frontmatter: {
          slug: 'zenn',
          title: 'zenn en',
          locale: 'en',
          canonical_url: 'https://zenn.dev/lacolaco/articles/zenn',
        },
        markdown: '# zenn en',
      },
    });
    const loaders = createPostLoaders(async () => [withCanonical]);
    const ja = createContext();
    const en = createContext();
    await loaders.ja.load(ja.context);
    await loaders.en.load(en.context);
    expect(ja.entries.get('a-zenn')?.data.canonical_url).toBe('https://zenn.dev/lacolaco/articles/zenn');
    expect(en.entries.get('a-zenn')?.data).not.toHaveProperty('canonical_url');
  });

  it('翻訳の本文も、ja の記事の画像の寸法を renderMarkdown に渡す', async () => {
    const { en } = createPostLoaders(async () => [jaWithTranslation]);
    const { context, renderMarkdown } = createContext();

    await en.load(context);

    const rendered = renderMarkdown.mock.calls[0][0];
    expect(rendered).toContain(MEDIA_FRONTMATTER_KEY);
    expect(rendered).toContain('https://media.lacolaco.net/x.png');
    expect(rendered).toContain('# both en');
    expect(rendered.startsWith('---\n')).toBe(true);
  });

  it('本文の前後の空白を落として body にする (従来の .md の読み込みと同じ)', async () => {
    const { ja } = createPostLoaders(() => Promise.resolve([post('a', 'trim', { markdown: '\n本文\n\n' })]));
    const { context, entries } = createContext();

    await ja.load(context);

    expect(entries.get('a')?.body).toBe('本文');
  });

  it('本文の先頭が水平線でも、本文と frontmatter が混ざらない', async () => {
    const { ja } = createPostLoaders(async () => [post('a', 'hr', { markdown: '---\n\nbody' })]);
    const { context, renderMarkdown } = createContext();

    await ja.load(context);

    expect(renderMarkdown.mock.calls[0][0].endsWith('---\n---\n\nbody')).toBe(true);
  });

  it('2 つのコレクションは同じ取得を共有し、次の読み込みでは取り直す', async () => {
    let calls = 0;
    const fetchPosts = vi.fn(async () => {
      calls += 1;
      return calls === 1 ? [jaOnly, enOriginal] : [enOriginal];
    });
    const { ja, en } = createPostLoaders(fetchPosts);
    const first = createContext();
    const firstEn = createContext();

    await Promise.all([ja.load(first.context), en.load(firstEn.context)]);
    expect(fetchPosts).toHaveBeenCalledTimes(1);

    // CMS で取り下げられた記事は、次の読み込みで消える
    const second = createContext();
    second.entries.set('a-ja', { id: 'a-ja', data: {} });
    await ja.load(second.context);
    expect(fetchPosts).toHaveBeenCalledTimes(2);
    expect([...second.entries.keys()]).toEqual([]);
  });

  it('内容が変わらない記事は描画し直さず、変わった記事だけを描画する', async () => {
    let markdown = '# v1';
    const { ja } = createPostLoaders(async () => [jaOnly, post('a-changed', 'changed', { markdown })]);
    const { context, entries, renderMarkdown } = createContext();

    await ja.load(context);
    expect(renderMarkdown).toHaveBeenCalledTimes(2);

    markdown = '# v2';
    await ja.load(context);
    expect(renderMarkdown).toHaveBeenCalledTimes(3);
    expect(renderMarkdown.mock.calls[2][0]).toContain('# v2');
    expect(entries.get('a-changed')?.body).toBe('# v2');
    expect(entries.has('a-ja')).toBe(true);
  });

  it('取得に失敗したら読み込みも失敗する', async () => {
    const { ja } = createPostLoaders(async () => {
      throw new Error('CMS down');
    });
    const { context } = createContext();

    await expect(ja.load(context)).rejects.toThrow('CMS down');
  });
});
