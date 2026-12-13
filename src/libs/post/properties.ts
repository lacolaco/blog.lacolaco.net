import { getCmsClient } from '../cms/client';
import type { Tag, Channel } from './schema';

// 定義は CMS から 1 回だけ取る。呼び出し側 (ChannelBadge、一覧のクエリ、channel-order) は同期のまま使うため、
// モジュールの評価時に top-level await で解決する。コレクションにすると呼び出し側がすべて非同期になる
const properties = await getCmsClient().fetchProperties();

export const tags = properties.tags;

export function getTagByName(name: string): Tag | undefined {
  return tags.find((tag) => tag.name === name);
}

export const channels = properties.channels;

export function getChannelByName(name: string): Channel | undefined {
  return channels.find((channel) => channel.name === name);
}
