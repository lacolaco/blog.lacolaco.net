---
name: verify-blog
description: blog.lacolaco.netの実物 (Astroのdevサーバーと検索APIのWorkerのローカル実行) を起動し、読者と同じ操作をヘッドレスChromeで行って、証跡 (アクセシビリティツリー、スクリーンショット、通信、HTTP応答) を残す。サイトの機能の変更を実物で確かめるとき、UIや検索の挙動を報告の前に証明するとき、機能の一覧 (features/) に沿って回帰を見るときに使う。
---

# verify-blog

サイトを実物で動かして確かめる手順。対象は読者が触るWebサイト (Astro) で、サイト内検索のAPI (`tools/search-worker`、Cloudflare Workers) もローカルで同時に動かす。いいねAPIは本番のFirestoreにしかつながらないので、ローカルでは操作できない (`features/likes.md`)。

すべて`.agents/skills/verify-blog/scripts/stack.sh`で行う。以下の`$S`はこのパス、`$R`は`launch`が出力する`RUN_DIR`を指す。

## 前提

- Node.js 24以上と`lsof`があり、リポジトリの直下で`pnpm install`済みであること。`stack.sh`は`node_modules`のastroとwranglerを直接起動する。
- ブラウザは`npx`で取得する`chrome-devtools-mcp`のCLI (`chrome-devtools`) を、このrun専用のセッションとして使う。初回は取得に時間がかかる。システムのGoogle Chromeを一時プロファイルで起動する。リポジトリの`.mcp.json`のChrome DevTools MCPは既定のプロファイルを1つのブラウザで共有し、他のセッションが使っていると起動できないので、この手順では使わない。
- 本番の認証情報は使わない。CloudflareとGCPにログインしていなくても動く。

## 起動

```bash
S="$(git rev-parse --show-toplevel)/.agents/skills/verify-blog/scripts/stack.sh"
$S launch
# RUN_DIR=/tmp/verify-blog/<日時>-<pid>
# index: {"count":<記事数>}
# READY SITE_URL=http://127.0.0.1:<port> WORKER_URL=http://127.0.0.1:<port> EVIDENCE=<RUN_DIR>/evidence
R=<RUN_DIR の値>
```

`launch`は初回のコンパイルとCLIの取得で数分かかることがある。Bashのタイムアウトを600000 msにして実行する。途中で打ち切られたら、出力済みの`RUN_DIR`に対して`cleanup`を実行する。

`launch`が行うこと:

1. 空いているポートを3つ選ぶ (サイト、Worker、Workerのインスペクター)。
2. `wrangler dev --local`で検索Workerを起動する。Durable Objectの保存先は`$R/state/wrangler`で、毎回空から始まる。管理用トークンとCORSの許可 (サイトのオリジンだけ) は`$R/state/worker.env`で渡す。
3. `astro dev --ignore-lock`でサイトを起動する。`PUBLIC_SEARCH_API_URL`でローカルのWorkerを検索先にする。`--ignore-lock`によって、利用者が同じチェックアウトで動かしているdevサーバーとロックを奪い合わない。
4. サイトの`/search-docs.json` (本番のCIが索引に送るものと同じ生成処理) を取り、Workerの`PUT /api/search/admin/index`に送る。
5. このrun専用のヘッドレスChromeのデーモンを起動する。

`READY`が出たら使える状態である。`FAIL ... see <log>`で止まったら、そのログ (`$R/state/site.log`、`worker.log`、`browser.log`) を読む。最初の起動はcontentの同期で1分ほどかかることがある。

## 点検

操作の前と、挙動がおかしいと感じたときに必ず実行する。読み取りだけで、何も変えない。

```bash
$S doctor $R
```

全行が`ok`なら操作してよい。確かめる項目は、両サーバーのプロセスグループが動いていること、各ポートを待ち受けているのがこのrunのプロセスであること、サイトの検索ダイアログがローカルのWorkerを向いていること、索引が`Angular`に結果を返すこと、WorkerがサイトのオリジンにCORSを許可していること、ブラウザのデーモンが動いていること、である。devサーバーはコードの変更を拾うが、検索の索引は起動時の記事のままである。`content/`を変えたら、cleanupしてから起動し直す。

## 操作

ブラウザの操作は`$S browser $R <tool> <必須引数...> [--任意引数 値]`で行う。toolは`chrome-devtools --help`の一覧と同じ (例: `navigate_page`、`take_snapshot`、`click`、`fill`、`type_text`、`press_key`、`evaluate_script`、`list_network_requests`、`take_screenshot`、`emulate`)。必須引数は位置で渡し、任意引数はフラグで渡す。`--filePath`は絶対パスで渡す (CLIは`/tmp`で動くので、相対パスは`/tmp`からになる)。

```bash
source "$R/state/env"                                # SITE_URL と WORKER_URL を読み込む
$S browser $R navigate_page 1 --url "$SITE_URL/"     # ページ ID は 1 (起動直後の about:blank)
$S browser $R take_snapshot 1                        # uid 付きのアクセシビリティツリー
$S browser $R click 1 <uid> --includeSnapshot true
$S browser $R type_text 1 "Signal Forms"             # フォーカス中の入力欄に入力する
$S browser $R press_key 1 "Control+k"
$S browser $R emulate 1 --viewport "375x812x3,mobile,touch"
```

- 要素はsnapshotのロールとアクセシブルネーム (例: `button "検索"`、`combobox "記事を検索"`) で特定し、その行のuidを使う。uidはsnapshotごとに変わるので、操作のたびに取り直す。
- このバージョンのCLIには`wait_for`が無い。状態の変化は`evaluate_script`で待つ (各機能のファイルに式がある)。
- 既定のビューポートは縦長のデスクトップである。UIの変更は、AGENTS.mdの決まりどおり4幅 (375、768、1024、1440) を`emulate 1 --viewport "<幅>x900x1"` (375は`"375x812x3,mobile,touch"`) で切り替えて確かめる。
- 機能ごとの手順は[features/README.md](features/README.md)から選ぶ。
- HTTPの応答そのもの (RSS、Markdown版、OG画像) は`curl`で確かめる。

## 証跡

- 置き場所は`$R/evidence/<機能 ID>/`で、cleanupの後も残る。報告にはこの絶対パスを書く。
- UIの証明は、操作の後の`take_snapshot 1 --filePath <絶対パス>.aria.txt`と`take_screenshot 1 --filePath <絶対パス>.png`の組にする。最後の画面だけでなく、操作の結果の状態 (結果の一覧、遷移先のURLと見出し) を残す。
- 副作用は画面と別に確かめる。検索なら`list_network_requests 1 --resourceTypes fetch`でWorkerへの要求と状態コードを残す。
- 本物の利用者の経路を通す。テスト用の入口や内部の関数を呼んで代わりにしない。
- 置き換え (モック) は、もともと本番と切り離されている境界でだけ使う。この手順のローカルのWorkerと索引はそれにあたる。本番のWorker、本番のFirestore、本番のGAには要求を送らない (分析は本番のホスト名でしか読み込まれない)。

## 後始末

```bash
$S cleanup $R
```

ブラウザのデーモン (そのChromeも) を止め、`launch`が作った2つのプロセスグループだけを止めて、`$R/state`を消す。`$R/evidence`は消さない。プロセス名やポート番号から探して止めることはしない。失敗した試行の後も毎回実行する。`launch`自体が失敗したときは、`launch`が起動した物を止めて`state/`を消しているので、cleanupは`nothing to stop`と出して終わる。

## 補助スクリプト

`scripts/stack.sh` (実行可能) だけを使う。サブコマンドは`launch`、`doctor <RUN_DIR>`、`browser <RUN_DIR> <tool> ...`、`cleanup <RUN_DIR>`。証跡の置き場所の親は環境変数`VERIFY_BLOG_ROOT`で変えられる (既定は`/tmp/verify-blog`)。chrome-devtools-mcpのバージョンは`stack.sh`の`CDT`の行で固定している。
