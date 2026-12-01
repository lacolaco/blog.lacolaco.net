import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, it } from 'node:test';
import { getChannels } from '../../src/libs/compat.ts';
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
      ['notion/posts/source.md', 'public-ja', true, '2024-01-01'],
      ['posts/sub/source.en.md', 'public-en', true, '2024-01-01'],
      ['posts/draft.md', 'draft', false, '2024-01-01'],
      ['posts/scheduled.md', 'scheduled', true, '2999-01-01'],
      ['notion/posts/sub/ignored.md', 'ignored', true, '2024-01-01'],
    ] as const) {
      const file = join(root, name);
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(
        file,
        `---\nslug: ${slug}\ntitle: Title\npublished: ${published}\ncreated_time: ${created}\n---\nBody\n`,
      );
    }
    assert.deepEqual(
      loadCorpus(root).map(({ slug, locale }) => [slug, locale]),
      [
        ['public-ja', 'ja'],
        ['public-en', 'en'],
      ],
    );
  });

  it('channels は本番 (search-docs.json) と同じ getChannels の並び順になる', () => {
    const corpus = loadCorpus();
    const multi = corpus.filter((d) => d.channels.length > 1);
    // 前提: 並べ替えが効果を持つ、複数のチャンネルを持つ記事がある
    assert.ok(multi.length > 0);
    for (const d of corpus) {
      // getChannels は CollectionEntry を受けるが、使うのは data.channels だけ
      const expected = getChannels({ data: { channels: d.channels } } as Parameters<typeof getChannels>[0]);
      assert.deepEqual(d.channels, expected, `${d.slug}:${d.locale}`);
    }
  });
});
