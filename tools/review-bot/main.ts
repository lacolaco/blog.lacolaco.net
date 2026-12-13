import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { query } from '@anthropic-ai/claude-agent-sdk';
import { REVIEW_SCHEMA, buildPrompt, parseKind, toolsFor } from './review.ts';

/**
 * PR を Claude でレビューし、結果を GitHub Actions のステップ出力 structured_output に書く。
 * 使い方: tsx tools/review-bot/main.ts <content|code>  (env: PR_NUMBER, GH_TOKEN, GH_REPO, ANTHROPIC_API_KEY)
 */
async function main(): Promise<void> {
  const kind = parseKind(process.argv[2]);
  const prNumber = process.env.PR_NUMBER;
  const outputFile = process.env.GITHUB_OUTPUT;
  if (!prNumber || !outputFile) throw new Error('PR_NUMBER and GITHUB_OUTPUT are required');

  const diff = execFileSync('gh', ['pr', 'diff', prNumber], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const tools = toolsFor(kind);

  for await (const message of query({
    prompt: buildPrompt(kind, diff),
    options: {
      tools,
      allowedTools: tools,
      permissionMode: 'dontAsk',
      // 作業ディレクトリの .claude/ などの設定を読み込まない
      settingSources: [],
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
