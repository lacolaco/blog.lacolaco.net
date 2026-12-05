import { queryAvailablePosts } from '@lib/query';
import { getPostIdentity } from '../libs/post/identity';
import { channels } from '../libs/post/properties';
import { buildIndexDoc } from '../libs/search/index-doc';

// サイト内検索 API (tools/search-worker) の索引に入れる記事データ。出力先は SEARCH_INDEX_PATH と一致させる。
// デプロイの CI がこの JSON を検索 Worker へ送り、Worker が索引を全件入れ替える。
// 公開済みの記事 (queryAvailablePosts) だけを入れる。ja と en は別の記事として並べる。
// このファイルは検索 Worker への入力であり、サイトの配信物ではない (.dockerignore で Docker イメージから除く)。
export async function GET() {
  const posts = await queryAvailablePosts();
  const channelOrder = channels.map((channel) => channel.name);
  const docs = posts.map((post) =>
    buildIndexDoc(
      {
        ...getPostIdentity(post),
        title: post.data.title,
        createdTime: post.data.created_time,
        channels: post.data.channels,
        body: post.body,
      },
      channelOrder,
    ),
  );
  return Response.json(docs);
}
