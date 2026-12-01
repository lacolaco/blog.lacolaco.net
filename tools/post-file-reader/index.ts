import { readdirSync, readFileSync, realpathSync, statSync, type Dirent } from 'node:fs';
import { join } from 'node:path';
import { parse as parseYaml } from 'yaml';
import { z } from 'zod';
import type { Locale } from '../../src/libs/post/locale.ts';

export type Frontmatter = Record<string, unknown>;

export class PostValidationError extends Error {}
export class NotAPostError extends PostValidationError {}

const date = z
  .string()
  .transform((value) => new Date(value))
  .pipe(z.date());
const postFields = z.object({
  slug: z.string().min(1),
  title: z.string().min(1),
  created_time: date,
  last_edited_time: date.optional(),
  channels: z.array(z.string()).default([]),
});

export interface PostFile {
  frontmatter: Frontmatter;
  body: string;
  markdown: string;
}

export interface PostRecord extends PostFile {
  slug: string;
  locale: Locale;
  title: string;
  createdTime: Date;
  lastEditedTime: Date | undefined;
  published: boolean;
  channels: string[];
}

function isFrontmatterMapping(value: unknown): value is Frontmatter {
  return typeof value === 'object' && value !== null && Object.getPrototypeOf(value) === Object.prototype;
}

// YAML の値に行頭の `---` が現れないことが前提で、現れれば frontmatter の終端として扱う。
const POST_FRONTMATTER = /^---\r?\n([\s\S]*?)(?<=\n)---[ \t]*(?:\r?\n(?:\r?\n)?|$)([\s\S]*)/;

export function readPostFileLenient(filePath: string): PostFile {
  const markdown = readFileSync(filePath, 'utf8');
  const match = POST_FRONTMATTER.exec(markdown);
  if (!match) {
    throw new NotAPostError(`${filePath} に frontmatter がない`);
  }
  let frontmatter: unknown;
  try {
    frontmatter = parseYaml(match[1]);
  } catch (cause) {
    const reason = cause instanceof Error ? cause.message : String(cause);
    throw new PostValidationError(`${filePath} の frontmatter を読めない: ${reason}`, { cause });
  }
  if (!isFrontmatterMapping(frontmatter)) {
    throw new NotAPostError(`${filePath} の frontmatter が記事の形をしていない`);
  }
  return { frontmatter, body: match[2], markdown };
}

export function readPostFile(filePath: string): PostRecord {
  return validatePostFile(filePath, readPostFileLenient(filePath));
}

/** 読み込み済みの記事ファイルを検証する。同じファイルを2度読まずに済む */
export function validatePostFile(filePath: string, post: PostFile): PostRecord {
  const fields = postFields.safeParse(post.frontmatter);
  if (!fields.success) {
    const details = fields.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`).join(', ');
    throw new PostValidationError(`${filePath} の frontmatter が不正: ${details}`);
  }
  const { slug, title, created_time, last_edited_time, channels } = fields.data;
  return {
    ...post,
    slug,
    locale: filePath.endsWith('.en.md') ? 'en' : 'ja',
    title,
    createdTime: created_time,
    lastEditedTime: last_edited_time,
    published: post.frontmatter.published === true,
    channels,
  };
}

// src/content.config.ts と同じく、同期ツリーは直下だけ、直接執筆ツリーは再帰で列挙する。
export const postTrees = {
  notion: { directory: 'notion/posts', recursive: false },
  authored: { directory: 'posts', recursive: true },
};

type PostTreeEntry =
  | { kind: 'file'; path: string }
  | { kind: 'other'; path: string; entry: Dirent; parent: string }
  | { kind: 'directory-error'; path: string; error: unknown; isRoot: boolean };

export function walkPostTree(
  directory: string,
  recursive: boolean,
  mode: 'glob' | 'physical',
): Generator<PostTreeEntry> {
  function* walk(dir: string, isRoot: boolean, ancestors: string[]): Generator<PostTreeEntry> {
    let entries: Dirent[];
    let parents = ancestors;
    try {
      if (mode === 'glob' && recursive) {
        const realDir = realpathSync(dir);
        if (ancestors.includes(realDir)) return;
        parents = [...ancestors, realDir];
      }
      entries = readdirSync(dir, { withFileTypes: true });
    } catch (error) {
      yield { kind: 'directory-error', path: dir, error, isRoot };
      return;
    }
    for (const entry of entries) {
      if (mode === 'glob' && entry.name.startsWith('.')) continue;
      const path = join(dir, entry.name);
      const md = entry.name.endsWith('.md');
      const target = mode === 'glob' && entry.isSymbolicLink() ? statSync(path, { throwIfNoEntry: false }) : entry;
      if (recursive && target?.isDirectory()) {
        yield* walk(path, false, parents);
      } else if (md && target?.isFile()) {
        yield { kind: 'file', path };
      } else if (md || (recursive && entry.isSymbolicLink())) {
        yield { kind: 'other', path, entry, parent: dir };
      }
    }
  }
  return walk(directory, true, []);
}

export function listPostFiles(contentRoot: string, scope: 'all' | 'notion' = 'all'): string[] {
  const files: string[] = [];
  const trees = scope === 'notion' ? [postTrees.notion] : Object.values(postTrees);
  for (const { directory, recursive } of trees) {
    for (const item of walkPostTree(
      join(contentRoot, directory),
      recursive,
      scope === 'notion' ? 'physical' : 'glob',
    )) {
      if (item.kind === 'file') files.push(item.path);
      if (item.kind === 'directory-error') {
        const { error } = item;
        if (scope === 'all' && item.isRoot && error instanceof Error && 'code' in error && error.code === 'ENOENT') {
          continue;
        }
        throw error;
      }
    }
  }
  return files;
}
