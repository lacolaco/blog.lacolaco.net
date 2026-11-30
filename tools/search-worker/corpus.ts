// 品質テスト用に、content/ の markdown からコーパスを作る (Node 専用)。
// 本番の索引は Astro のコンテンツコレクション (queryAvailablePosts) から作るが、テストはビルドに依存させないため、
// 同じ公開記事を markdown ファイルから直接読む。日付の表示は品質テストの対象外なので先頭10文字を使う。
// channels は本番と同じ getChannels (src/libs/compat.ts) で並べる。
import { isPast } from 'date-fns';
import path from 'node:path';
import { getChannels } from '../../src/libs/compat.ts';
import { listPostFiles, readPostFile } from '../post-file-reader/index.ts';
import { toPlain } from './plain.ts';
import type { IndexDoc } from './search.ts';

const defaultContentRoot = path.resolve(import.meta.dirname, '../../content');

export function loadCorpus(contentRoot = defaultContentRoot): IndexDoc[] {
  const docs: IndexDoc[] = [];
  for (const file of listPostFiles(contentRoot)) {
    // Astro のビルドは同じ glob の記事を1件でも検証できなければ失敗するため、公開判定より先に検証して止める。
    const post = readPostFile(file);
    if (!post.published || !isPast(post.createdTime)) continue;
    docs.push({
      slug: post.slug,
      locale: post.locale,
      title: post.title,
      date: String(post.frontmatter.created_time).slice(0, 10),
      // getChannels は CollectionEntry を受けるが、使うのは data.channels だけ
      channels: getChannels({ data: { channels: post.channels } } as Parameters<typeof getChannels>[0]),
      body: toPlain(post.body),
    });
  }
  return docs;
}
