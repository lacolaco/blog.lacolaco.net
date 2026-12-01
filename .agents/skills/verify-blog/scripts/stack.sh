#!/usr/bin/env bash
# verify-blog の検証用スタック (astro dev + 検索 Worker のローカル実行 + この run 専用のヘッドレス Chrome) を扱う。
#   stack.sh launch            -> 起動して索引を入れ、RUN_DIR=... を出力する
#   stack.sh doctor  <RUN_DIR> -> 読み取りだけの点検
#   stack.sh browser <RUN_DIR> <tool> [args...] -> この run の Chrome で chrome-devtools CLI の tool を実行する
#   stack.sh cleanup <RUN_DIR> -> この run が起動したものだけを止め、state/ を消す。evidence/ は残す
set -euo pipefail

REPO="$(git -C "$(dirname "$0")" rev-parse --show-toplevel)"
ROOT="${VERIFY_BLOG_ROOT:-/tmp/verify-blog}"
mkdir -p "$ROOT" && ROOT="$(cd "$ROOT" && pwd)"
command -v lsof >/dev/null || { echo "lsof is required: launch and doctor use it to check that a port belongs to this run" >&2; exit 1; }
# 公開から 2 週間以上経った版に固定する。上げるときはこの行だけを変える
CDT=(env CHROME_DEVTOOLS_MCP_NO_UPDATE_CHECKS=1 npx -y -p chrome-devtools-mcp@1.13.0 chrome-devtools)

cdt() { "${CDT[@]}" "$@"; }

# launch の途中で失敗したら、それまでに起動したものを止める
abort_launch() {
  if [[ -n "${BROWSER_SESSION:-}" ]]; then cdt stop --sessionId "$BROWSER_SESSION" >/dev/null 2>&1 || true; fi
  local g
  for g in ${SITE_PGID:-} ${WORKER_PGID:-}; do kill -TERM -- "-$g" 2>/dev/null || true; done
  rm -rf "$RUN_DIR/state"
  echo "launch failed; stopped what it started and removed $RUN_DIR/state" >&2
}

free_port() { node -e 'const s=require("net").createServer();s.listen(0,"127.0.0.1",()=>{console.log(s.address().port);s.close()})'; }

load() {
  RUN_DIR="${1:?RUN_DIR is required}"
  RUN_DIR="${RUN_DIR%/}"
  [[ -f "$RUN_DIR/state/env" ]] || { echo "FAIL no state at $RUN_DIR/state/env" >&2; exit 1; }
  # shellcheck disable=SC1091
  source "$RUN_DIR/state/env"
}

wait_http() { # url timeout_sec
  local i
  for ((i = 0; i < $2; i++)); do
    curl -sf -o /dev/null "$1" && return 0
    sleep 1
  done
  return 1
}

launch() {
  RUN_DIR="$ROOT/$(date +%Y%m%d-%H%M%S)-$$"
  mkdir -p "$RUN_DIR/state/wrangler" "$RUN_DIR/evidence"
  local site_port worker_port inspector_port token session
  site_port="$(free_port)"
  worker_port="$(free_port)"
  inspector_port="$(free_port)"
  token="$(node -e 'console.log(require("crypto").randomUUID())')"
  # chrome-devtools CLI のデーモンは sessionId ごとに別で、16 進とハイフンだけを受け付ける
  session="$(node -e 'console.log(require("crypto").randomUUID())')"

  # Worker のローカル変数。--var は値の ':' で分割されるので env ファイルで渡す
  printf 'ADMIN_TOKEN=%s\nALLOWED_ORIGIN_PATTERN=^http://127\\.0\\.0\\.1:%s$\n' "$token" "$site_port" >"$RUN_DIR/state/worker.env"

  # set -m で各サーバーを別プロセスグループに置き、cleanup はそのグループだけを止める。
  # pnpm exec は子を別のプロセスグループへ移すので使わず、node で直接起動する。
  # astro dev はエージェントから呼ばれると自分を切り離して裏で動き、作業ツリーごとのロックで 2 つ目を拒む。
  # --ignore-lock は前面で動かし、ロックにも触れないので、利用者の dev サーバーと並べて動かせる
  trap abort_launch EXIT
  set -m
  (cd "$REPO" && WRANGLER_SEND_METRICS=false exec nohup node node_modules/wrangler/bin/wrangler.js dev \
    -c tools/search-worker/wrangler.jsonc --local --ip 127.0.0.1 --port "$worker_port" \
    --inspector-port "$inspector_port" --persist-to "$RUN_DIR/state/wrangler" \
    --env-file "$RUN_DIR/state/worker.env" --show-interactive-dev-session=false \
    >"$RUN_DIR/state/worker.log" 2>&1) &
  local worker_pgid=$!
  WORKER_PGID=$worker_pgid
  (cd "$REPO" && PUBLIC_SEARCH_API_URL="http://127.0.0.1:$worker_port" exec nohup node node_modules/astro/bin/astro.mjs dev \
    --ignore-lock --host 127.0.0.1 --port "$site_port" >"$RUN_DIR/state/site.log" 2>&1) &
  local site_pgid=$!
  SITE_PGID=$site_pgid
  set +m

  # source で読むので、値は printf %q で引用する
  {
    printf 'SITE_URL=%q\n' "http://127.0.0.1:$site_port"
    printf 'SITE_PORT=%q\n' "$site_port"
    printf 'WORKER_URL=%q\n' "http://127.0.0.1:$worker_port"
    printf 'WORKER_PORT=%q\n' "$worker_port"
    printf 'SITE_PGID=%q\n' "$site_pgid"
    printf 'WORKER_PGID=%q\n' "$worker_pgid"
    printf 'BROWSER_SESSION=%q\n' "$session"
  } >"$RUN_DIR/state/env"
  echo "RUN_DIR=$RUN_DIR"

  wait_http "http://127.0.0.1:$worker_port/api/search?q=x&locale=ja" 90 ||
    { echo "FAIL worker not ready; see $RUN_DIR/state/worker.log" >&2; exit 1; }
  # 初回の要求で content の同期とページのコンパイルが走るので長めに待つ
  wait_http "http://127.0.0.1:$site_port/" 240 ||
    { echo "FAIL site not ready; see $RUN_DIR/state/site.log" >&2; exit 1; }
  # 選んだポートを起動までの間に他のプロセスが取っていたら、別のサーバーに答えさせないよう止める
  owns_port "$site_port" "$site_pgid" && owns_port "$worker_port" "$worker_pgid" ||
    { echo "FAIL a chosen port is served by a process outside this run" >&2; exit 1; }

  # 本番の CI と同じ索引データ (search-docs.json) を dev サーバーから取り、ローカルの Worker に入れる
  curl -sf "http://127.0.0.1:$site_port/search-docs.json" -o "$RUN_DIR/state/search-docs.json"
  curl -sf -X PUT "http://127.0.0.1:$worker_port/api/search/admin/index" \
    -H "authorization: Bearer $token" -H 'content-type: application/json' \
    --data-binary "@$RUN_DIR/state/search-docs.json" | sed 's/^/index: /'
  echo

  # この run 専用のヘッドレス Chrome (一時プロファイル)。利用者の Chrome や他のセッションの MCP の Chrome には触れない
  BROWSER_SESSION=$session
  cdt start --sessionId "$session" --headless=true --isolated=true >"$RUN_DIR/state/browser.log" 2>&1 ||
    { echo "FAIL browser daemon did not start; see $RUN_DIR/state/browser.log" >&2; exit 1; }
  trap - EXIT
  echo "READY SITE_URL=http://127.0.0.1:$site_port WORKER_URL=http://127.0.0.1:$worker_port EVIDENCE=$RUN_DIR/evidence"
}

check() { # label command...
  if "${@:2}" >/dev/null 2>&1; then echo "ok   $1"; else echo "FAIL $1"; FAILED=1; fi
}

ours() { # pgid port: そのグループの先頭のプロセスが、この run がそのポートで起動したサーバーのままか (PID の再利用を除く)
  ps -o command= -p "$1" 2>/dev/null |
    grep -qE "node_modules/(wrangler/bin/wrangler\\.js|astro/bin/astro\\.mjs) dev .*--port $2( |\$)"
}

owns_port() { # port pgid: 待ち受けているプロセスがこの run のプロセスグループに属するか
  local pid
  pid="$(lsof -nP -iTCP:"$1" -sTCP:LISTEN -t | head -1)"
  [[ -n "$pid" && "$(ps -o pgid= -p "$pid" | tr -d ' ')" == "$2" ]]
}

doctor() {
  load "$1"
  FAILED=0
  check "site process group $SITE_PGID alive" ours "$SITE_PGID" "$SITE_PORT"
  check "worker process group $WORKER_PGID alive" ours "$WORKER_PGID" "$WORKER_PORT"
  check "port $SITE_PORT owned by this run" owns_port "$SITE_PORT" "$SITE_PGID"
  check "port $WORKER_PORT owned by this run" owns_port "$WORKER_PORT" "$WORKER_PGID"
  check "site serves the search dialog wired to the local worker" \
    sh -c "curl -sf '$SITE_URL/' | grep -q 'data-endpoint=\"$WORKER_URL/api/search\"'"
  check "worker index answers 'Angular' with hits" \
    sh -c "curl -sf '$WORKER_URL/api/search?q=Angular&locale=ja' | node -e 'process.exit(JSON.parse(require(\"fs\").readFileSync(0)).length>0?0:1)'"
  check "worker allows CORS from the site origin" \
    sh -c "curl -sf -D - -o /dev/null -H 'origin: $SITE_URL' '$WORKER_URL/api/search?q=x&locale=ja' | grep -qi 'access-control-allow-origin: $SITE_URL'"
  check "browser daemon for session $BROWSER_SESSION running" \
    sh -c "$(printf '%q ' "${CDT[@]}") status --sessionId '$BROWSER_SESSION' | grep -qx 'chrome-devtools-mcp daemon is running.'"
  echo "SITE_URL=$SITE_URL WORKER_URL=$WORKER_URL EVIDENCE=$RUN_DIR/evidence"
  return "$FAILED"
}

browser() {
  load "$1"
  shift
  cdt "$@" --sessionId "$BROWSER_SESSION"
}

cleanup() {
  local dir="${1:?RUN_DIR is required}"
  [[ -d "$dir" ]] || { echo "FAIL no run directory at $dir" >&2; exit 1; }
  # launch が失敗したときは、launch 自身が止めて state/ を消している
  if [[ ! -f "${1%/}/state/env" ]]; then
    echo "nothing to stop: no state at ${1%/}/state (evidence, if any, is at ${1%/}/evidence)"
    return 0
  fi
  load "$1"
  local g
  cdt stop --sessionId "$BROWSER_SESSION" || true
  # stop はデーモンと Chrome を止めるが、セッションの実行用ディレクトリ (空) を残す
  local rt
  rt="/tmp/chrome-devtools-mcp-$BROWSER_SESSION-$(id -u)"
  [[ -n "${XDG_RUNTIME_DIR:-}" ]] && rt="$XDG_RUNTIME_DIR/chrome-devtools-mcp-$BROWSER_SESSION"
  rmdir "$rt" 2>/dev/null || true
  # 先頭のプロセスがこの run のものと確かめたグループだけを止める。TERM で先頭が先に終わっても、残った子は KILL で止める
  local groups=()
  ours "$SITE_PGID" "$SITE_PORT" && groups+=("$SITE_PGID")
  ours "$WORKER_PGID" "$WORKER_PORT" && groups+=("$WORKER_PGID")
  for g in ${groups[@]+"${groups[@]}"}; do kill -TERM -- "-$g" 2>/dev/null || true; done
  sleep 2
  for g in ${groups[@]+"${groups[@]}"}; do kill -KILL -- "-$g" 2>/dev/null || true; done
  rm -rf "$RUN_DIR/state"
  echo "stopped; evidence kept at $RUN_DIR/evidence"
  ls -la "$RUN_DIR/evidence"
}

case "${1:-}" in
  launch) launch ;;
  doctor) doctor "${2:-}" ;;
  browser) browser "${@:2}" ;;
  cleanup) cleanup "${2:-}" ;;
  *) echo "usage: stack.sh launch | doctor <RUN_DIR> | browser <RUN_DIR> <tool> [args...] | cleanup <RUN_DIR>" >&2; exit 2 ;;
esac
