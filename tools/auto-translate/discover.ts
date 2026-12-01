import { listPostFiles, readPostFileLenient, type Frontmatter, type PostFile } from '../post-file-reader/index.ts';
import { isAutoTranslated } from './frontmatter.ts';

export function listJaFiles(contentRoot: string): string[] {
  return listPostFiles(contentRoot, 'notion').filter((file) => !file.endsWith('.en.md'));
}

export function readEn(enPath: string): PostFile | undefined {
  try {
    return readPostFileLenient(enPath);
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') return undefined;
    throw error;
  }
}

export type Action =
  | { kind: 'translate'; jaPath: string; enPath: string }
  | { kind: 'evaluate-cache'; jaPath: string; enPath: string }
  | { kind: 'protect-manual'; jaPath: string; enPath: string }
  | { kind: 'delete-orphan'; jaPath: string; enPath: string }
  | { kind: 'skip'; reason: string };

export interface ClassifyArgs {
  jaPath: string;
  enPath: string;
  ja: Frontmatter;
  en: Frontmatter | undefined;
}

export function jaToEnPath(jaPath: string): string {
  return jaPath.replace(/\.md$/, '.en.md');
}

export function classifyFile(args: ClassifyArgs): Action {
  const { jaPath, enPath, ja, en } = args;

  // 翻訳ソースは Notion 側で locale: ja を明示した記事に限る。
  if (ja.locale !== 'ja') {
    return { kind: 'skip', reason: 'not-ja-locale' };
  }

  const autoTranslate = ja.auto_translate === true;

  if (autoTranslate) {
    if (en === undefined) return { kind: 'translate', jaPath, enPath };
    if (isAutoTranslated(en)) return { kind: 'evaluate-cache', jaPath, enPath };
    return { kind: 'protect-manual', jaPath, enPath };
  }

  // auto_translate=false: 既存の auto en は孤立扱いで削除、それ以外は何もしない
  if (en !== undefined && isAutoTranslated(en)) {
    return { kind: 'delete-orphan', jaPath, enPath };
  }
  return { kind: 'skip', reason: 'auto-translate-disabled' };
}
