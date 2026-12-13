// Writes the CMS's published posts, translations and properties into content/cms so the build reads files only.
// Run by .github/workflows/cms-sync.yml on the CMS's cms_publish event. Locally it needs WARP connected to Zero Trust.
import { getCmsClient } from '../../src/libs/cms/client.ts';
import { CMS_CONTENT_DIR, contentFiles } from '../../src/libs/cms/files.ts';
import { writeContentDir } from './write.ts';

const client = getCmsClient();
const [posts, properties] = await Promise.all([client.fetchPosts(), client.fetchProperties()]);
// An empty response would delete every post and auto-merge an empty site; the blog always has published posts.
if (posts.length === 0) throw new Error('CMS Content API returned no posts; refusing to delete content/cms');
const files = contentFiles(posts, properties);

await writeContentDir(CMS_CONTENT_DIR, files);
console.log(`Wrote ${files.length} files to ${CMS_CONTENT_DIR}`);
