import { describe, expect, it } from 'vitest';
import { stringifyMediaFrontmatter, MEDIA_FRONTMATTER_KEY } from './media-frontmatter';

describe('stringifyMediaFrontmatter', () => {
  it('画像の url と寸法だけを frontmatter にして本文の前に置く', () => {
    const result = stringifyMediaFrontmatter('本文', [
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
      { block_id: 'c', bytes: 1, content_type: 'video/mp4', key: 'v.mp4', kind: 'video', url: 'https://m/v.mp4' },
    ]);

    expect(result.endsWith('---\n本文')).toBe(true);
    expect(result).toContain(MEDIA_FRONTMATTER_KEY);
    expect(result).toContain('https://m/k.png');
    expect(result).not.toContain('v.mp4');
    expect(result).not.toContain('block_id');
  });
});
