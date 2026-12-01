import channelDefinitions from '../../../content/notion/channels.json';

export function orderPostChannels(postChannels: readonly string[] = []): string[] {
  const order = channelDefinitions.map((channel) => channel.name);
  return [...postChannels].sort((a, b) => {
    const indexA = order.indexOf(a);
    const indexB = order.indexOf(b);
    return (indexA === -1 ? order.length : indexA) - (indexB === -1 ? order.length : indexB);
  });
}
