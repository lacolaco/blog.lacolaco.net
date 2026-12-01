// 品質テスト用に、content/ の markdown からコーパスを作る (Node 専用)。
// 本番の索引は Astro のコンテンツコレクション (queryAvailablePosts) から作るが、テストはビルドに依存させないため、
// 同じ公開記事を markdown ファイルから直接読み、本番と同じ索引データに変換する。
import { isPast } from 'date-fns';
import path from 'node:path';
import type { IndexDoc } from '../../src/libs/search/document.ts';
import { buildIndexDoc } from '../../src/libs/search/index-doc.ts';
import { listPostFiles, readPostFile } from '../post-file-reader/index.ts';

const defaultContentRoot = path.resolve(import.meta.dirname, '../../content');

export function loadCorpus(contentRoot = defaultContentRoot): IndexDoc[] {
  const docs: IndexDoc[] = [];
  for (const file of listPostFiles(contentRoot)) {
    // Astro のビルドは同じ glob の記事を1件でも検証できなければ失敗するため、公開判定より先に検証して止める。
    const post = readPostFile(file);
    if (!post.published || !isPast(post.createdTime)) continue;
    docs.push(buildIndexDoc(post));
  }
  return docs;
}
