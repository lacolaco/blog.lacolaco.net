export type ReviewKind = 'content' | 'code';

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

const CONTENT_INSTRUCTIONS = `このPRに含まれるブログ記事コンテンツの変更をレビューしてください。
下のdiffのうち、コンテンツファイル（content/**, public/images/**）の変更のみを対象に文面チェックを行ってください。
コード変更が含まれる場合がありますが、レビュー対象外です。

チェック項目:
- 明らかな誤字脱字・typo（日本語・英語両方）
- 技術用語のスペルミス
- マークダウン構文の明らかな誤り（閉じ忘れ等）

チェック対象外（指摘しないこと）:
- 文体・表現の好み
- 内容の技術的正誤
- frontmatter（---で囲まれたYAML部分）の変更
- 画像ファイルの変更
- コードファイルの変更

結果をJSONで返してください。問題がなければ approved: true、問題があれば approved: false。summary にレビューの要約、issues 配列に具体的な指摘を入れてください。`;

const CODE_INSTRUCTIONS = `このPRのコード変更をレビューしてください。
下のdiffのうち、コードファイルの変更のみを対象にレビューを行ってください。
コンテンツ変更（content/**, public/images/**, manifest.json）が含まれる場合がありますが、レビュー対象外です。
作業ディレクトリはPRのベース側のリポジトリです。周辺のコードはRead・Glob・Grepで参照できます。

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

export function buildPrompt(kind: ReviewKind, diff: string): string {
  const instructions = kind === 'content' ? CONTENT_INSTRUCTIONS : CODE_INSTRUCTIONS;
  return `${instructions}\n\n<diff>\n${diff}\n</diff>`;
}

/** content-review は diff だけで判定するのでツールを渡さない。code-review はベース側のコードを読めるようにする。 */
export function toolsFor(kind: ReviewKind): string[] {
  return kind === 'content' ? [] : ['Read', 'Glob', 'Grep'];
}

export function parseKind(value: string | undefined): ReviewKind {
  if (value === 'content' || value === 'code') return value;
  throw new Error(`Usage: review-bot <content|code> (got ${value ?? 'nothing'})`);
}
