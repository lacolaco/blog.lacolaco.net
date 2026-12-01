import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, it } from 'node:test';
import { loadCorpus } from './corpus.ts';

describe('loadCorpus', () => {
  // Astro のビルドは同じ glob の記事を1件でも検証できなければ失敗する。品質テストも同じ記事で止める
  it('frontmatter の不備をパスと理由付きの誤りにする', (t) => {
    const root = mkdtempSync(join(tmpdir(), 'search-corpus-'));
    t.after(() => rmSync(root, { recursive: true, force: true }));
    const posts = join(root, 'posts');
    mkdirSync(posts);
    const broken = join(posts, 'a.md');
    writeFileSync(broken, '---\n\n---\n');
    assert.throws(
      () => loadCorpus(root),
      (error: Error) => /frontmatter/.test(error.message) && error.message.includes(broken),
    );
  });

  it('本番と同じく公開日を過ぎた公開記事だけを frontmatter の slug で索引に入れる', (t) => {
    const root = mkdtempSync(join(tmpdir(), 'search-corpus-'));
    t.after(() => rmSync(root, { recursive: true, force: true }));
    for (const [name, slug, published, created] of [
      ['notion/posts/source.md', 'public-ja', true, '2024-01-01T15:00:00Z'],
      ['posts/sub/source.en.md', 'public-en', true, '2024-01-01T14:59:59Z'],
      ['posts/draft.md', 'draft', false, '2024-01-01'],
      ['posts/scheduled.md', 'scheduled', true, '2999-01-01'],
      ['notion/posts/sub/ignored.md', 'ignored', true, '2024-01-01'],
    ] as const) {
      const file = join(root, name);
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(
        file,
        `---\nslug: ${slug}\ntitle: Title\npublished: ${published}\ncreated_time: ${created}\nchannels: [Angular, Code]\n---\n# Body\n`,
      );
    }
    assert.deepEqual(loadCorpus(root), [
      {
        slug: 'public-ja',
        locale: 'ja',
        title: 'Title',
        date: '2024-01-02',
        channels: ['Code', 'Angular'],
        body: 'Body',
      },
      {
        slug: 'public-en',
        locale: 'en',
        title: 'Title',
        date: '2024-01-01',
        channels: ['Code', 'Angular'],
        body: 'Body',
      },
    ]);
  });
});
