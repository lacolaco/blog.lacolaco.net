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
下のdiffはコードファイルの変更だけに絞ってあります（content/**, public/images/**, manifest.json, pnpm-lock.yaml は除外）。これを対象にレビューを行ってください。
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

export function buildPrompt(diff: string): string {
  const { included, omitted } = filterDiff(diff);
  const omittedNote =
    omitted.length > 0
      ? `\n\n対象外として diff から除いたファイル:\n${omitted.map((path) => `- ${path}`).join('\n')}`
      : '';
  return `${INSTRUCTIONS}${omittedNote}\n\n<diff>\n${included}\n</diff>`;
}

const NON_CODE_PATHS = [/^content\//, /^public\/images\//, /^manifest\.json$/, /^pnpm-lock\.yaml$/];

/** gh pr diff の出力をファイルごとに分け、コードのファイルだけを残す */
export function filterDiff(diff: string): { included: string; omitted: string[] } {
  const sections = diff.split(/^(?=diff --git )/m).filter((section) => section.startsWith('diff --git '));
  const included: string[] = [];
  const omitted: string[] = [];
  for (const section of sections) {
    const path = /^diff --git a\/.+ b\/(.+)$/m.exec(section)?.[1];
    if (path === undefined) throw new Error(`Unexpected diff header: ${section.split('\n', 1)[0]}`);
    if (NON_CODE_PATHS.some((pattern) => pattern.test(path))) omitted.push(path);
    else included.push(section);
  }
  return { included: included.join(''), omitted };
}
