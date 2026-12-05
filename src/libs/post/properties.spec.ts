import { describe, expect, it, vi } from 'vitest';

vi.mock('../cms/client', () => ({
  getCmsClient: () => ({
    fetchProperties: () =>
      Promise.resolve({
        tags: [
          { id: 't1', name: 'Angular', color: 'red', description: null },
          { id: 't2', name: 'Rust', color: 'brown', description: 'memo' },
        ],
        channels: [
          { id: 'c1', name: 'Code', color: 'blue', description: null },
          { id: 'c2', name: 'Life', color: 'purple', description: null },
        ],
      }),
  }),
}));

describe('properties', () => {
  it('tags と channels の定義を CMS から、返ってきた順序のまま持つ', async () => {
    const { tags, channels } = await import('./properties');

    expect(tags.map((tag) => tag.name)).toEqual(['Angular', 'Rust']);
    expect(channels.map((channel) => channel.name)).toEqual(['Code', 'Life']);
  });

  it('名前で定義を引ける', async () => {
    const { getTagByName, getChannelByName } = await import('./properties');

    expect(getTagByName('Rust')?.color).toBe('brown');
    expect(getTagByName('Nope')).toBeUndefined();
    expect(getChannelByName('Life')?.id).toBe('c2');
  });

  it('記事の channels を定義の順に並べ、未定義のものを最後に置く', async () => {
    const { orderPostChannels } = await import('./channel-order');

    expect(orderPostChannels(['Unknown', 'Life', 'Code'])).toEqual(['Code', 'Life', 'Unknown']);
  });
});
