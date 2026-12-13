import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const ROUTE = fileURLToPath(new URL('../../pages/og/[slug].png.ts', import.meta.url));
const PROPERTIES = fileURLToPath(new URL('../post/properties.ts', import.meta.url));

function resolveImport(from: string, specifier: string): string | undefined {
  const base = resolve(dirname(from), specifier);
  return [`${base}.ts`, `${base}.tsx`, `${base}/index.ts`, base].find(
    (path) => /\.tsx?$/.test(path) && existsSync(path),
  );
}

// 相対 import を辿った閉包。エイリアス (@lib/*) は辿れないので、使われたら別に報告する
function closure(entry: string): { files: Set<string>; aliases: string[] } {
  const files = new Set<string>();
  const aliases: string[] = [];
  const queue = [entry];
  while (queue.length > 0) {
    const file = queue.pop()!;
    if (files.has(file)) continue;
    files.add(file);
    const source = readFileSync(file, 'utf8');
    for (const match of source.matchAll(/(?:from|import)\s*\(?\s*'([^']+)'/g)) {
      const specifier = match[1];
      if (specifier.startsWith('@lib/')) aliases.push(`${file}: ${specifier}`);
      else if (specifier.startsWith('.')) {
        const next = resolveImport(file, specifier);
        if (next) queue.push(next);
      }
    }
  }
  return { files, aliases };
}

// OG 画像のルート (src/pages/og) は Cloud Run で実行時に動く (prerender = false)。
// post/properties.ts はモジュール評価時に CMS を取るので、認証の無い実行時に取り込まれると全リクエストが落ちる
describe('OG 画像ルートの import', () => {
  const { files, aliases } = closure(ROUTE);

  it('post/properties.ts に推移的にも到達しない', () => {
    expect(files.size).toBeGreaterThan(1);
    expect(files).not.toContain(PROPERTIES);
  });

  it('辿れないエイリアス (@lib/*) を使わない', () => {
    expect(aliases).toEqual([]);
  });
});
