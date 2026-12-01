import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, it } from 'node:test';

const script = join(import.meta.dirname, 'delete-search-preview.sh');

const dirs: string[] = [];
afterEach(() => {
  while (dirs.length) rmSync(dirs.pop()!, { recursive: true, force: true });
});

// wrangler 4.168.0 の preview delete が標準エラーへ出す内容 (API を模したサーバーへ実際に向けて得た出力)
const notFound = `✘ [ERROR] A request to the Cloudflare API (/accounts/acc/workers/workers/blog-search/previews/pr-2382) failed.

  Preview not found. [code: 10025]`;
const malformed = `✘ [ERROR] Received a malformed response from the API

  upstream connect error or disconnect/reset before headers. reset reason: remote connection failure
  DELETE /accounts/acc/workers/workers/blog-search/previews/pr-2382 -> 503 Service Unavailable`;
const authError = `✘ [ERROR] A request to the Cloudflare API (/accounts/acc/workers/workers/blog-search/previews/pr-2382) failed.

  Authentication error [code: 10000]`;

// wrangler のスタブを PATH の先頭に置いてスクリプトを実行する。results は呼び出しごとの [終了コード, 標準エラー] で、尽きたら成功
function run(args: string[], results: [number, string][]) {
  const dir = mkdtempSync(join(tmpdir(), 'wrangler-stub-'));
  dirs.push(dir);
  writeFileSync(join(dir, 'results.json'), JSON.stringify(results));
  writeFileSync(
    join(dir, 'wrangler'),
    `#!/usr/bin/env node
const fs = require('fs');
const d = ${JSON.stringify(dir)};
fs.appendFileSync(d + '/calls.log', 'wrangler ' + process.argv.slice(2).join(' ') + '\\n');
const n = fs.readFileSync(d + '/calls.log', 'utf8').trim().split('\\n').length;
const [code, err] = JSON.parse(fs.readFileSync(d + '/results.json', 'utf8'))[n - 1] || [0, ''];
if (err) process.stderr.write(err + '\\n');
process.exit(code);
`,
  );
  chmodSync(join(dir, 'wrangler'), 0o755);
  const result = spawnSync('bash', [script, ...args], {
    env: { ...process.env, PATH: `${dir}:${process.env.PATH}`, RETRY_DELAY_SECONDS: '0' },
    encoding: 'utf8',
  });
  let calls: string[] = [];
  try {
    calls = readFileSync(join(dir, 'calls.log'), 'utf8').trim().split('\n');
  } catch {
    // 呼び出しが無かった
  }
  return { status: result.status, calls, stderr: result.stderr };
}

const deleteCall = (n: number) =>
  `wrangler preview delete -c tools/search-worker/wrangler.jsonc --name pr-${n} --skip-confirmation`;

describe('delete-search-preview.sh', () => {
  it('PR 番号の Preview を削除する', () => {
    const { status, calls } = run(['2382'], []);
    assert.equal(status, 0);
    assert.deepEqual(calls, [deleteCall(2382)]);
  });

  it('Preview が最初から無ければ成功する (code 10025)', () => {
    const { status, calls } = run(['2382'], [[1, notFound]]);
    assert.equal(status, 0);
    assert.deepEqual(calls, [deleteCall(2382)]);
  });

  it('応答が解釈できなかったら削除をやり直し、Preview が既に無ければ成功する', () => {
    const { status, calls } = run(
      ['2382'],
      [
        [1, malformed],
        [1, notFound],
      ],
    );
    assert.equal(status, 0);
    assert.deepEqual(calls, [deleteCall(2382), deleteCall(2382)]);
  });

  it('応答が解釈できなかったら削除をやり直し、やり直しで削除できれば成功する', () => {
    const { status, calls } = run(['2382'], [[1, malformed]]);
    assert.equal(status, 0);
    assert.deepEqual(calls, [deleteCall(2382), deleteCall(2382)]);
  });

  it('やり直しも応答が解釈できなければ失敗する', () => {
    const { status, calls, stderr } = run(
      ['2382'],
      [
        [1, malformed],
        [1, malformed],
      ],
    );
    assert.equal(status, 1);
    assert.equal(calls.length, 2);
    assert.match(stderr, /malformed response/);
  });

  it('認証の失敗などそれ以外のエラーは、やり直さずに失敗する', () => {
    const { status, calls, stderr } = run(['2382'], [[1, authError]]);
    assert.equal(status, 1);
    assert.deepEqual(calls, [deleteCall(2382)]);
    assert.match(stderr, /code: 10000/);
  });

  it('PR 番号が数字でなければ wrangler を呼ばずに失敗する', () => {
    const { status, calls } = run(['main'], []);
    assert.notEqual(status, 0);
    assert.deepEqual(calls, []);
  });
});
