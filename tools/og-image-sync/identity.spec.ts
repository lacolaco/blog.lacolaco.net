import { strict as assert } from 'node:assert';
import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { test } from 'node:test';
import { getOgImageIdentity } from '../../src/libs/og-image/hash.ts';
import { getPostIdentity } from '../../src/libs/post/identity.ts';
import { isTarget, toTargetOrSkip } from './discover.ts';
import { prepareStaging } from './paths.ts';
import { writeRenderedImages } from './write.ts';

test('記事のentryの識別から得たOG画像名と、CIが書き出すファイル名が一致する', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'og-identity-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const filePath = join(root, 'article.en.md');
  const slug = 'article #1';
  await writeFile(
    filePath,
    `---\ntitle: An article\nslug: '${slug}'\ncreated_time: 2024-01-02\npublished: true\n---\n\nArticle body.\n`,
  );

  const identity = getOgImageIdentity({ filePath, ...getPostIdentity({ collection: 'postsEn', data: { slug } }) });
  const target = toTargetOrSkip(filePath);
  assert.ok(isTarget(target));
  const { stagingDir, outputDir } = await prepareStaging(root);
  await writeRenderedImages([target], outputDir, () => Promise.resolve(Buffer.from('png')));

  const written = await readdir(outputDir);
  assert.deepEqual(written, [identity.fileName]);
  assert.equal(identity.objectKey, relative(stagingDir, join(outputDir, written[0])));
  assert.equal(identity.urlPath, `og/${encodeURIComponent(identity.fileName)}`);
  assert.ok(identity.urlPath.includes('article%20%231'));
});
