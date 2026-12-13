import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { ContentFile } from '../../src/libs/cms/files.ts';

/**
 * Replaces the whole directory with the given files, so posts the CMS no longer returns (unpublished) disappear.
 */
export async function writeContentDir(dir: string, files: readonly ContentFile[]): Promise<void> {
  await rm(dir, { recursive: true, force: true });
  for (const file of files) {
    const target = path.join(dir, file.path);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, file.content);
  }
}
