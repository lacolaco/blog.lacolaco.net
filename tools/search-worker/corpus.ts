// Builds the quality-test corpus from the CMS files in the repository (Node only).
// The production index comes from the content collections (queryAvailablePosts); the test must not depend on a build,
// so it reads the same files and converts them to the same index documents.
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { isPast } from 'date-fns';
import { CmsProperties } from '../../src/libs/cms/client.ts';
import {
  CMS_CONTENT_DIR,
  parsePostFile,
  POSTS_DIRS,
  PROPERTIES_FILE,
  type PostFile,
} from '../../src/libs/cms/files.ts';
import { PostFrontmatter } from '../../src/libs/post/schema.ts';
import type { IndexDoc } from '../../src/libs/search/document.ts';
import { buildIndexDoc } from '../../src/libs/search/index-doc.ts';

function toDoc({ locale, frontmatter, markdown }: PostFile, channelOrder: readonly string[]): IndexDoc | undefined {
  // Astro's build fails on any post whose frontmatter does not validate, so validate before the publish check.
  const data = PostFrontmatter.parse(frontmatter);
  if (!data.published || !isPast(data.created_time)) return undefined;
  return buildIndexDoc(
    {
      slug: data.slug,
      // ビルドと同じく、ファイルを置いたコレクションの locale を使う
      locale,
      title: data.title,
      createdTime: data.created_time,
      channels: data.channels,
      body: markdown,
    },
    channelOrder,
  );
}

async function readPostFiles(dir: string, locale: PostFile['locale']): Promise<PostFile[]> {
  const names = (await readdir(dir)).filter((name) => name.endsWith('.md')).sort();
  return Promise.all(names.map(async (name) => parsePostFile(locale, await readFile(path.join(dir, name), 'utf8'))));
}

export async function loadCorpus(contentDir: string = CMS_CONTENT_DIR): Promise<IndexDoc[]> {
  const properties = CmsProperties.parse(JSON.parse(await readFile(path.join(contentDir, PROPERTIES_FILE), 'utf8')));
  const channelOrder = properties.channels.map((channel) => channel.name);
  const files = [
    ...(await readPostFiles(path.join(contentDir, POSTS_DIRS.ja), 'ja')),
    ...(await readPostFiles(path.join(contentDir, POSTS_DIRS.en), 'en')),
  ];
  return files.flatMap((file) => toDoc(file, channelOrder) ?? []);
}
