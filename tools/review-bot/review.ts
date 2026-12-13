import { z } from 'zod';

export const REVIEW_SCHEMA = {
  type: 'object',
  properties: {
    approved: { type: 'boolean' },
    summary: { type: 'string' },
    issues: {
      type: 'array',
      items: {
        type: 'object',
        properties: { file: { type: 'string' }, description: { type: 'string' } },
        required: ['file', 'description'],
      },
    },
  },
  required: ['approved', 'summary', 'issues'],
} as const;

/** Claude が使えるツール。作業ディレクトリ (PR のベース側) の周辺コードを読むためだけに使う */
export const REVIEW_TOOLS = ['Read', 'Glob', 'Grep'];

const INSTRUCTIONS = `このPRのコード変更をレビューしてください。
下のdiffはファイルごとの変更を「### 状態: パス」の見出しで並べ、コードファイルの変更だけに絞ってあります（content/**, public/images/**, manifest.json, pnpm-lock.yaml は除外）。これを対象にレビューを行ってください。
作業ディレクトリはPRのベース側（変更前）のリポジトリです。周辺のコードはRead・Glob・Grepで参照できます。

レビュー観点:
- コード品質とベストプラクティス
- 潜在的なバグや問題点
- パフォーマンスの考慮事項
- セキュリティの懸念
- テストカバレッジ

リポジトリのAGENTS.mdを参照し、スタイルや慣例に従ってください。

結果をJSONで返してください。
- issues が空（このPRで修正すべき問題がない）の場合のみ approved: true
- このPRで修正可能な問題があれば、重大度を問わず issues に含め、approved: false とする
- このPRのスコープ外の問題（既存コードの技術的負債等）は issues に含めない
summary にレビューの要約、issues 配列に具体的な指摘を入れてください。`;

const PrFile = z.object({
  filename: z.string(),
  previous_filename: z.string().optional(),
  status: z.string(),
  patch: z.string().optional(),
});
export type PrFile = z.infer<typeof PrFile>;

/** `gh api repos/{repo}/pulls/{n}/files --paginate --jq '.[]'` の出力 (1行に1件の JSON) を読む */
export function parsePrFiles(output: string): PrFile[] {
  return output
    .split('\n')
    .filter((line) => line.length > 0)
    .map((line) => PrFile.parse(JSON.parse(line)));
}

const NON_CODE_PATHS = [/^content\//, /^public\/images\//, /^manifest\.json$/, /^pnpm-lock\.yaml$/];
const isNonCode = (path: string) => NON_CODE_PATHS.some((pattern) => pattern.test(path));

/** 変更前と変更後のパスがどちらもコード以外のファイルだけを除く */
export function splitFiles(files: PrFile[]): { code: PrFile[]; omitted: string[] } {
  const code: PrFile[] = [];
  const omitted: string[] = [];
  for (const file of files) {
    const paths = [file.filename, file.previous_filename].filter((path) => path !== undefined);
    if (paths.every(isNonCode)) omitted.push(file.filename);
    else code.push(file);
  }
  return { code, omitted };
}

function renderFile(file: PrFile): string {
  const path = file.previous_filename ? `${file.previous_filename} → ${file.filename}` : file.filename;
  return `### ${file.status}: ${path}\n${file.patch ?? '(GitHub の API が差分を返さなかった)'}`;
}

export function buildPrompt(files: PrFile[]): string {
  const { code, omitted } = splitFiles(files);
  const omittedNote =
    omitted.length > 0
      ? `\n\n対象外として diff から除いたファイル:\n${omitted.map((path) => `- ${path}`).join('\n')}`
      : '';
  return `${INSTRUCTIONS}${omittedNote}\n\n<diff>\n${code.map(renderFile).join('\n\n')}\n</diff>`;
}
