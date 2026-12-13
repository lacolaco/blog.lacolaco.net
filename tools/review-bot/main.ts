import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { query } from '@anthropic-ai/claude-agent-sdk';
import { REVIEW_SCHEMA, REVIEW_TOOLS, buildPrompt, parsePrFiles } from './review.ts';

/**
 * PR のコード変更を Claude でレビューし、結果を GitHub Actions のステップ出力 structured_output に書く。
 * env: PR_NUMBER, GITHUB_OUTPUT, GH_TOKEN, GH_REPO, ANTHROPIC_API_KEY
 */
async function main(): Promise<void> {
  const prNumber = process.env.PR_NUMBER;
  const outputFile = process.env.GITHUB_OUTPUT;
  if (!prNumber || !outputFile) throw new Error('PR_NUMBER and GITHUB_OUTPUT are required');

  const repo = process.env.GH_REPO;
  if (!repo) throw new Error('GH_REPO is required');
  // gh pr diff の見出しは引用符やエスケープを含みうるため、パスを構造化して返す API から取る
  const files = parsePrFiles(
    execFileSync('gh', ['api', '--paginate', '--jq', '.[]', `repos/${repo}/pulls/${prNumber}/files`], {
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
    }),
  );

  for await (const message of query({
    prompt: buildPrompt(files),
    options: {
      tools: REVIEW_TOOLS,
      // 作業ディレクトリ内の読み取りは承認なしで通る。外を読む要求だけが canUseTool に来るので拒否する
      canUseTool: () =>
        Promise.resolve({ behavior: 'deny', message: 'Only files in the working directory can be read.' }),
      // 承認を canUseTool に回す。省略すると auto モードで分類器が読み取りを許可しうる
      permissionMode: 'default',
      // 作業ディレクトリの .claude/ などの設定を読み込まない
      settingSources: [],
      // 作業ディレクトリの外 (/proc/*/environ など) の読み取りを、どのモードでも拒否する
      settings: { permissions: { blockReadsOutsideWorkingDirectories: true } },
      // PR のファイルは取得済みなので、Claude のプロセスに GitHub のトークンを渡さない
      env: { ...process.env, GH_TOKEN: undefined },
      outputFormat: { type: 'json_schema', schema: REVIEW_SCHEMA },
    },
  })) {
    if (message.type !== 'result') continue;
    console.log(
      JSON.stringify({
        subtype: message.subtype,
        is_error: message.is_error,
        result: 'result' in message ? message.result : undefined,
        total_cost_usd: message.total_cost_usd,
        permission_denials: message.permission_denials,
      }),
    );
    if (message.subtype === 'success' && !message.is_error && message.structured_output) {
      appendFileSync(outputFile, `structured_output=${JSON.stringify(message.structured_output)}\n`);
      return;
    }
  }
  throw new Error('Claude returned no structured_output');
}

await main();
