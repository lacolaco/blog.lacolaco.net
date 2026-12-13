import { CmsProperties } from '../cms/client';
import data from '../../../content/cms/properties.json';
import type { Tag, Channel } from './schema';

// 定義は tools/cms-sync が CMS から content/cms/properties.json に書いたもの
const properties = CmsProperties.parse(data);

export const tags = properties.tags;

export function getTagByName(name: string): Tag | undefined {
  return tags.find((tag) => tag.name === name);
}

export const channels = properties.channels;

export function getChannelByName(name: string): Channel | undefined {
  return channels.find((channel) => channel.name === name);
}
