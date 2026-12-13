import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { CmsPost } from '../../src/libs/cms/client.ts';
import { loadCorpus } from './corpus.ts';

function post(frontmatter: Record<string, unknown>, translation: CmsPost['translation'] = null): CmsPost {
  return {
    article_id: 'id',
    revision: 1,
    frontmatter: {
      title: 'Title',
      tags: [],
      last_edited_time: '2024-01-01',
      ...frontmatter,
    } as unknown as CmsPost['frontmatter'],
    markdown: '# Body\n\n',
    media: [],
    english: null,
    translation,
  };
}

const properties = () =>
  Promise.resolve({
    tags: [],
    channels: ['Code', 'Angular'].map((name) => ({ id: name, name, color: 'gray', description: null })),
  });

describe('loadCorpus', () => {
  // Astro のビルドは記事を1件でも検証できなければ失敗する。品質テストも同じ記事で止める
  it('frontmatter の不備は誤りにする', async () => {
    await assert.rejects(() => loadCorpus(() => Promise.resolve([post({ locale: 'ja' })]), properties));
  });

  it('本番と同じく公開日を過ぎた公開記事だけを slug で索引に入れ、翻訳は en の文書にする', async () => {
    const docs = await loadCorpus(
      () =>
        Promise.resolve([
          post(
            {
              slug: 'public-ja',
              published: true,
              created_time: '2024-01-01T15:00:00Z',
              channels: ['Angular', 'Code'],
              locale: 'ja',
              auto_translate: true,
            },
            {
              source_hash: 'h',
              frontmatter: {
                title: 'En',
                slug: 'public-ja',
                published: true,
                created_time: '2024-01-01T15:00:00Z',
                tags: [],
                last_edited_time: '2024-01-01',
                locale: 'en',
              },
              markdown: 'English\n',
            },
          ),
          post({ slug: 'public-en', published: true, created_time: '2024-01-01T14:59:59Z', locale: 'en' }),
          post({ slug: 'draft', published: false, created_time: '2024-01-01', locale: 'ja' }),
          post({ slug: 'scheduled', published: true, created_time: '2999-01-01', locale: 'ja' }),
        ]),
      properties,
    );
    assert.deepEqual(
      docs.map((d) => [d.slug, d.locale, d.title, d.date, d.body]),
      [
        ['public-ja', 'ja', 'Title', '2024-01-02', 'Body'],
        ['public-ja', 'en', 'En', '2024-01-02', 'English'],
        ['public-en', 'en', 'Title', '2024-01-01', 'Body'],
      ],
    );
    assert.deepEqual(docs[0].channels, ['Code', 'Angular']);
  });

  it('en の原稿に付いた翻訳は索引に入れない (ビルドと同じ規則)', async () => {
    const docs = await loadCorpus(
      () =>
        Promise.resolve([
          post(
            { slug: 'en-t', published: true, created_time: '2024-01-01', locale: 'en' },
            {
              source_hash: 'h',
              frontmatter: {
                title: 'Stray',
                slug: 'en-t',
                published: true,
                created_time: '2024-01-01',
                tags: [],
                last_edited_time: '2024-01-01',
                locale: 'en',
              },
              markdown: 'Stray\n',
            },
          ),
        ]),
      properties,
    );
    assert.deepEqual(
      docs.map((d) => [d.slug, d.locale, d.title]),
      [['en-t', 'en', 'Title']],
    );
  });

  it('翻訳は frontmatter の locale にかかわらず en の文書にする (ビルドと同じ規則)', async () => {
    const docs = await loadCorpus(
      () =>
        Promise.resolve([
          post(
            { slug: 'copied', published: true, created_time: '2024-01-01', locale: 'ja', auto_translate: true },
            {
              source_hash: 'h',
              frontmatter: {
                title: 'Copied',
                slug: 'copied',
                published: true,
                created_time: '2024-01-01',
                tags: [],
                last_edited_time: '2024-01-01',
                locale: 'ja',
              },
              markdown: 'Copied\n',
            },
          ),
        ]),
      properties,
    );
    assert.deepEqual(
      docs.map((d) => [d.slug, d.locale, d.title]),
      [
        ['copied', 'ja', 'Title'],
        ['copied', 'en', 'Copied'],
      ],
    );
  });
});
