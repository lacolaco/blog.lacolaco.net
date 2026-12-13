// Sorts a post's channels by the CMS-defined order; unknown channels go last in their original order.
export function sortChannels(postChannels: readonly string[], order: readonly string[]): string[] {
  return [...postChannels].sort((a, b) => {
    const indexA = order.indexOf(a);
    const indexB = order.indexOf(b);
    return (indexA === -1 ? order.length : indexA) - (indexB === -1 ? order.length : indexB);
  });
}
