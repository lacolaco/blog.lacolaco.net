import { describe, expect, it } from 'vitest';
import type { CmsPost, CmsProperties } from './client';
import { contentFiles, parsePostFile, type ContentFile } from './files';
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

const properties: CmsProperties = { tags: [], channels: [] };

function posts(...items: CmsPost[]): Map<string, ReturnType<typeof parsePostFile>> {
  const files: ContentFile[] = contentFiles(items, properties).filter((file) => file.path.endsWith('.md'));
  return new Map(
    files.map((file) => [file.path, parsePostFile(file.path.startsWith('posts-en/') ? 'en' : 'ja', file.content)]),
  );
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
});

describe('contentFiles', () => {
  it('ja の記事は posts、en の原稿と ja の記事の英語版は posts-en に、article_id のファイル名で置く', () => {
    expect([...posts(jaWithTranslation, jaOnly, enOriginal).keys()].sort()).toEqual([
      'posts-en/a-en.md',
      'posts-en/a-ja-en.md',
      'posts/a-ja-en.md',
      'posts/a-ja.md',
    ]);
  });

  it('タグとチャンネルの定義を properties.json に置く', () => {
    const file = contentFiles([], properties).find((f) => f.path === 'properties.json');
    expect(JSON.parse(file?.content ?? '')).toEqual(properties);
  });

  it('英語の原稿に翻訳が付いていても、原稿の 1 件だけを置く', () => {
    const enWithStrayTranslation = post('a-en-t', 'en-t', {
      frontmatter: { slug: 'en-t', title: 'original en', locale: 'en' },
      translation: { source_hash: 'h', frontmatter: { title: 'stray' }, markdown: '# stray' },
    });
    const files = posts(enWithStrayTranslation);
    expect([...files.keys()]).toEqual(['posts-en/a-en-t.md']);
    expect(files.get('posts-en/a-en-t.md')?.frontmatter.title).toBe('original en');
  });

  it('auto_translate の無い ja の記事は、翻訳が付いていても英語版を置かない', () => {
    const unflagged = post('a-unflagged', 'unflagged', {
      translation: { source_hash: 'h', frontmatter: { title: 'unflagged en' }, markdown: '# unflagged en' },
    });
    expect([...posts(unflagged).keys()]).toEqual(['posts/a-unflagged.md']);
  });

  it('手書きの英語版のある ja の記事は、翻訳ではなく手書きの英語版をそのページの画像とともに置く', () => {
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
      translation: { source_hash: 'h', frontmatter: { title: 'machine en' }, markdown: '# machine en' },
    });
    const en = posts(withEnglish).get('posts-en/a-hand.md');
    expect(en).toEqual({
      locale: 'en',
      frontmatter: {
        slug: 'hand',
        title: 'hand en',
        locale: 'en',
        canonical_url: 'https://example.com/hand',
        [MEDIA_FRONTMATTER_KEY]: [{ url: 'https://media.lacolaco.net/en.png', width: 320, height: 240 }],
      },
      markdown: '# hand en',
    });
  });

  it('auto_translate の無い ja の記事でも、手書きの英語版は置く', () => {
    const withEnglish = post('a-hand', 'hand', {
      english: {
        article_id: 'a-hand-en',
        revision: 1,
        frontmatter: { slug: 'hand', title: 'hand en', locale: 'en' },
        markdown: '# hand en',
        media: [],
      },
    });
    expect(posts(withEnglish).get('posts-en/a-hand.md')?.frontmatter.title).toBe('hand en');
  });

  it('翻訳には ja の原稿から複製された canonical_url を入れず、ja の記事の画像の寸法を付ける', () => {
    const withCanonical = post('a-zenn', 'zenn', {
      frontmatter: {
        slug: 'zenn',
        title: 'zenn ja',
        locale: 'ja',
        auto_translate: true,
        canonical_url: 'https://zenn.dev/x',
      },
      media: [media('x.png', { width: 640, height: 480 })],
      translation: {
        source_hash: 'h',
        frontmatter: { slug: 'zenn', title: 'zenn en', locale: 'en', canonical_url: 'https://zenn.dev/x' },
        markdown: '# zenn en',
      },
    });
    const files = posts(withCanonical);
    expect(files.get('posts/a-zenn.md')?.frontmatter.canonical_url).toBe('https://zenn.dev/x');
    expect(files.get('posts-en/a-zenn.md')?.frontmatter).not.toHaveProperty('canonical_url');
    expect(files.get('posts-en/a-zenn.md')?.frontmatter[MEDIA_FRONTMATTER_KEY]).toEqual([
      { url: 'https://media.lacolaco.net/x.png', width: 640, height: 480 },
    ]);
  });

  it('日付の形の文字列は文字列のまま読み戻せる', () => {
    const dated = post('a-date', 'date', {
      frontmatter: { slug: 'date', title: 'yes', locale: 'ja', created_time: '2024-01-01T15:00:00Z', count: 1 },
    });
    expect(posts(dated).get('posts/a-date.md')?.frontmatter).toMatchObject({
      title: 'yes',
      created_time: '2024-01-01T15:00:00Z',
      count: 1,
    });
  });

  it('本文の前後の空白を落とし、本文の先頭が水平線でも frontmatter と混ざらない', () => {
    const files = posts(post('a', 'hr', { markdown: '\n---\n\nbody\n\n' }));
    expect(files.get('posts/a.md')?.markdown).toBe('---\n\nbody');
    expect(files.get('posts/a.md')?.frontmatter.slug).toBe('hr');
  });
});
