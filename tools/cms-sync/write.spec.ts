import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readdir, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { writeContentDir } from './write.ts';

describe('writeContentDir', () => {
  it('CMS が返さなくなった記事 (取り下げ) のファイルを消し、返した記事だけを書く', async () => {
    const dir = path.join(await mkdtemp(path.join(tmpdir(), 'cms-sync-')), 'cms');
    await mkdir(path.join(dir, 'posts'), { recursive: true });
    await writeFile(path.join(dir, 'posts', 'unpublished.md'), 'old');
    await writeFile(path.join(dir, 'posts', 'kept.md'), 'old');

    await writeContentDir(dir, [
      { path: 'posts/kept.md', content: 'new' },
      { path: 'posts-en/kept.md', content: 'en' },
    ]);

    assert.deepEqual((await readdir(path.join(dir, 'posts'))).sort(), ['kept.md']);
    assert.equal(await readFile(path.join(dir, 'posts', 'kept.md'), 'utf8'), 'new');
    assert.equal(await readFile(path.join(dir, 'posts-en', 'kept.md'), 'utf8'), 'en');
  });
});
