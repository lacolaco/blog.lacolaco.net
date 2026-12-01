// 記事から検索の索引の文書を作る。本番の索引 (src/pages/search-docs.json.ts) と品質テストのコーパスが同じ関数を使う。
import { TZDate } from '@date-fns/tz';
import { format } from 'date-fns';
import { toPlain } from '../../../tools/search-worker/plain.ts';
import { orderPostChannels } from '../post/channel-order.ts';
import type { IndexDoc } from './document.ts';

export type IndexPost = Pick<IndexDoc, 'slug' | 'locale' | 'title'> & {
  createdTime: Date;
  channels?: readonly string[];
  body?: string;
};

export function buildIndexDoc(post: IndexPost): IndexDoc {
  return {
    slug: post.slug,
    locale: post.locale,
    title: post.title,
    date: format(new TZDate(post.createdTime, 'Asia/Tokyo'), 'yyyy-MM-dd'),
    channels: orderPostChannels(post.channels),
    body: toPlain(post.body ?? ''),
  };
}
