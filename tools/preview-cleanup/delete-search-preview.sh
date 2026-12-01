#!/usr/bin/env bash
# 使い方: delete-search-preview.sh <PR 番号>
# 検索 API の Workers Preview pr-<番号> を削除する。リポジトリのルートで wrangler を PATH に置いて実行する (pnpm exec)。
set -uo pipefail

pr_number="${1:?PR 番号を渡す}"
if [[ ! "$pr_number" =~ ^[0-9]+$ ]]; then
  echo "PR 番号は数字で渡す: ${pr_number}" >&2
  exit 2
fi

# 判定に使う出力も、ジョブのログに残すため標準エラーへ流す
delete_preview() {
  local status
  err=$(wrangler preview delete -c tools/search-worker/wrangler.jsonc --name "pr-${pr_number}" --skip-confirmation 2>&1)
  status=$?
  echo "$err" >&2
  return "$status"
}

if delete_preview; then
  exit 0
fi
# 応答が解釈できなくても削除は済んでいることがある。wrangler に Preview の一覧が無いので、削除をやり直して結果で判定する
if [[ "$err" == *"Received a malformed response from the API"* ]]; then
  sleep "${RETRY_DELAY_SECONDS:-5}"
  if delete_preview; then
    exit 0
  fi
fi
# Preview が既に無い (片付け済み、またはデプロイされなかった PR)。片付けの目的は達しているので成功にする
if [[ "$err" == *"Preview not found. [code: 10025]"* ]]; then
  echo "Preview pr-${pr_number} は既に無いので、片付けは済んでいる" >&2
  exit 0
fi
exit 1
