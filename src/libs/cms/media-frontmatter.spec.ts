import { describe, expect, it } from 'vitest';
import { mediaFrontmatterImages } from './media-frontmatter';

describe('mediaFrontmatterImages', () => {
  it('画像の url と寸法だけを返し、動画は含めない', () => {
    const result = mediaFrontmatterImages([
      {
        block_id: 'b',
        bytes: 1,
        content_type: 'image/png',
        key: 'k.png',
        kind: 'image',
        url: 'https://m/k.png',
        width: 2,
        height: 1,
      },
      { block_id: 'd', bytes: 1, content_type: 'image/svg+xml', key: 's.svg', kind: 'image', url: 'https://m/s.svg' },
      { block_id: 'c', bytes: 1, content_type: 'video/mp4', key: 'v.mp4', kind: 'video', url: 'https://m/v.mp4' },
    ]);

    expect(result).toEqual([{ url: 'https://m/k.png', width: 2, height: 1 }, { url: 'https://m/s.svg' }]);
  });
});
