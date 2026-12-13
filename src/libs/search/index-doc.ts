// 記事から検索の索引の文書を作る。本番の索引 (src/pages/search-docs.json.ts) と品質テストのコーパスが同じ関数を使う。
import { TZDate } from '@date-fns/tz';
import { format } from 'date-fns';
import { toPlain } from '../../../tools/search-worker/plain.ts';
import { sortChannels } from '../post/order-channels.ts';
import type { IndexDoc } from './document.ts';

export type IndexPost = Pick<IndexDoc, 'slug' | 'locale' | 'title'> & {
  createdTime: Date;
  channels?: readonly string[];
  body?: string;
};

// channelOrder is the channel names in CMS order. It is passed in so that tools tests need no CMS access.
export function buildIndexDoc(post: IndexPost, channelOrder: readonly string[]): IndexDoc {
  return {
    slug: post.slug,
    locale: post.locale,
    title: post.title,
    date: format(new TZDate(post.createdTime, 'Asia/Tokyo'), 'yyyy-MM-dd'),
    channels: sortChannels(post.channels ?? [], channelOrder),
    body: toPlain(post.body ?? ''),
  };
}
