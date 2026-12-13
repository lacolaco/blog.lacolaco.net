import { sortChannels } from './order-channels';
import { channels } from './properties';

export function orderPostChannels(postChannels: readonly string[] = []): string[] {
  return sortChannels(
    postChannels,
    channels.map((channel) => channel.name),
  );
}
