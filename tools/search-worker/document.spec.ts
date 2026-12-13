import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { basename } from 'node:path';
import { describe, it } from 'node:test';
import { isIndexDocs, isSearchHits, SEARCH_INDEX_PATH } from '../../src/libs/search/document.ts';
import { buildIndexDoc } from '../../src/libs/search/index-doc.ts';

describe('SEARCH_INDEX_PATH', () => {
  it('索引を出力するページのルートと同じファイル名を指す', () => {
    const repoRoot = new URL('../../', import.meta.url);
    assert.ok(SEARCH_INDEX_PATH.startsWith('dist/client/'));
    assert.ok(existsSync(new URL(`src/pages/${basename(SEARCH_INDEX_PATH)}.ts`, repoRoot)));
  });
});

describe('buildIndexDoc', () => {
  it('記事の識別情報、東京の日付、チャンネル順、平文を索引に使う', () => {
    const channels = ['Unknown B', 'Angular', 'Unknown A', 'Code'];
    assert.deepEqual(
      buildIndexDoc(
        {
          slug: 'a',
          locale: 'en',
          title: 'Title',
          createdTime: new Date('2026-01-01T15:00:00Z'),
          channels,
          body: '# Heading\n\n**Text** and [link](https://example.com)\n',
        },
        ['Code', 'Angular'],
      ),
      {
        slug: 'a',
        locale: 'en',
        title: 'Title',
        date: '2026-01-02',
        channels: ['Code', 'Angular', 'Unknown B', 'Unknown A'],
        body: 'Heading\n\nText and link',
      },
    );
    assert.deepEqual(channels, ['Unknown B', 'Angular', 'Unknown A', 'Code']);
  });

  it('本文とチャンネルのない日本語記事も索引に入れられる', () => {
    assert.deepEqual(
      buildIndexDoc({ slug: 'a', locale: 'ja', title: '題名', createdTime: new Date('2026-01-01T14:59:59Z') }, []),
      { slug: 'a', locale: 'ja', title: '題名', date: '2026-01-01', channels: [], body: '' },
    );
  });
});

describe('isIndexDocs', () => {
  const doc = { slug: 'a', locale: 'ja', title: 't', date: '2026-01-01', channels: ['Angular'], body: 'b' };

  it('記事の配列を受け付ける', () => {
    assert.equal(isIndexDocs([doc, { ...doc, locale: 'en' }]), true);
    assert.equal(isIndexDocs([]), true);
  });

  it('形が違うものは受け付けない', () => {
    for (const value of [
      {},
      [{ ...doc, locale: 'fr' }],
      [{ ...doc, channels: [1] }],
      [{ ...doc, body: undefined }],
      [null],
    ]) {
      assert.equal(isIndexDocs(value), false);
    }
  });
});

describe('isSearchHits', () => {
  const hit = {
    slug: 'a',
    title: 't',
    date: '2026-01-01',
    channels: ['Code'],
    snippet: 'a😀bc',
    highlights: [
      [1, 3],
      [3, 5],
    ],
  };

  it('起点が UTF-16 の一致範囲を持つ検索結果と空の配列を受け付ける', () => {
    assert.equal(isSearchHits([hit]), true);
    assert.equal(isSearchHits([]), true);
  });

  it('形が違う検索結果は受け付けない', () => {
    for (const value of [
      { hits: [] },
      [null],
      [{ ...hit, slug: 1 }],
      [{ ...hit, channels: [1] }],
      [{ ...hit, snippet: null }],
    ]) {
      assert.equal(isSearchHits(value), false);
    }
  });

  it('抜粋の外や重なった一致範囲は受け付けない', () => {
    for (const highlights of [
      undefined,
      [[1]],
      [[0.5, 2]],
      [[2, 2]],
      [[0, 6]],
      [[-1, 2]],
      [
        [3, 4],
        [0, 2],
      ],
      [
        [0, 3],
        [2, 4],
      ],
    ]) {
      assert.equal(isSearchHits([{ ...hit, highlights }]), false, JSON.stringify(highlights));
    }
  });
});
