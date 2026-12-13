// Builds the quality-test corpus from the CMS Content API (Node only).
// The production index comes from the content collections (queryAvailablePosts); the test must not depend on a build,
// so it reads the same public posts straight from the API and converts them to the same index documents.
import { isPast } from 'date-fns';
import { getCmsClient, type CmsPost, type CmsProperties } from '../../src/libs/cms/client.ts';
import { postSources } from '../../src/libs/cms/sources.ts';
import { PostFrontmatter } from '../../src/libs/post/schema.ts';
import type { IndexDoc } from '../../src/libs/search/document.ts';
import { buildIndexDoc } from '../../src/libs/search/index-doc.ts';

type Source = { frontmatter: unknown; markdown: string };

function toDoc({ frontmatter, markdown }: Source, channelOrder: readonly string[]): IndexDoc | undefined {
  // Astro's build fails on any post whose frontmatter does not validate, so validate before the publish check.
  const data = PostFrontmatter.parse(frontmatter);
  if (!data.published || !isPast(data.created_time)) return undefined;
  return buildIndexDoc(
    {
      slug: data.slug,
      locale: data.locale === 'en' ? 'en' : 'ja',
      title: data.title,
      createdTime: data.created_time,
      channels: data.channels,
      body: markdown.trim(),
    },
    channelOrder,
  );
}

export async function loadCorpus(
  fetchPosts: () => Promise<CmsPost[]> = () => getCmsClient().fetchPosts(),
  fetchProperties: () => Promise<CmsProperties> = () => getCmsClient().fetchProperties(),
): Promise<IndexDoc[]> {
  const docs: IndexDoc[] = [];
  const channelOrder = (await fetchProperties()).channels.map((channel) => channel.name);
  for (const post of await fetchPosts()) {
    for (const source of postSources(post)) {
      const doc = toDoc(source, channelOrder);
      if (doc) docs.push(doc);
    }
  }
  return docs;
}
