# いいね

読者は記事のページのハートのボタンを押して記事にいいねを付け、もう一度押して外す。ボタンの数は全読者の合計で、同じブラウザ (localStorageのclient ID) の状態は再読み込みしても残る。保存先はサーバーの`/api/likes/<slug>`の先のFirestoreである。

## Sub-features

- `likes-status`: 記事を開くと、合計の数と自分が押したかが出る。
- `likes-toggle`: 押すと付き、もう一度押すと外れる。
- `likes-persist`: 再読み込みしても状態と数が残る。

## How to get to it (user POV)

- 記事のページの見出しの下のボタン (compact) を押す。
- 記事の末尾の大きいボタン (standard) を押す。
- どちらも名前は`button "いいね (<数>)"`、英語の記事では`button "Like (<数>)"`で、押した状態は`pressed`になる。

## Driving it with stack.sh

Preconditions:

- ローカルのrunでは操作できない。APIは`FIRESTORE_DATABASE`が無く、GCPのメタデータサーバーも無いので500を返す。ローカルで`FIRESTORE_DATABASE`を設定して動かそうとしない (本番のデータベースは`likes`)。
- 操作する場所はPRのプレビュー環境 (Cloud Runのサービス`web-pr-<番号>`) で、データベースは本番と別の`likes-preview`である。プレビューは`src/`や設定ファイルなどを変えるPRにだけ作られる (`deploy-preview.yml`の`paths`)。URLはPRの`<!-- deploy-preview-comment -->`を含むボットのコメントにある。`gh pr view <番号> --json comments --jq '.comments[].body' | grep -o 'https://web-pr-[^ )]*'`。
- ブラウザは`$S launch`のrunのものを使ってよい (サーバーは使わない)。`PREVIEW=<URL>`、`E=$R/evidence/likes && mkdir -p $E`。

- **ローカルで失敗を確かめる (任意)。** `$S browser $R navigate_page 1 --url "$SITE_URL/posts/angular-error-boundary"`、`$S browser $R list_network_requests 1 --resourceTypes fetch`。`GET $SITE_URL/api/likes/angular-error-boundary [500]`で、ボタンは`button "いいね (0)"`のまま。これは既知の状態で、機能の不具合ではない。
- **状態を読む。** `$S browser $R navigate_page 1 --url "$PREVIEW/posts/angular-error-boundary"`、`take_snapshot 1`。`button "いいね (<n>)"`が2つあり (この`<n>`を元の数として控える)、`list_network_requests 1 --resourceTypes fetch`に`GET .../api/likes/angular-error-boundary [200]`がある。
- **付ける。** standardのボタンを`click 1 <uid> --includeSnapshot true`。名前が`いいね (<n+1>)`になり`pressed`。通信に`POST .../api/likes/angular-error-boundary [200]`がある。`take_snapshot 1 --filePath $E/liked.aria.txt`、`take_screenshot 1 --filePath $E/liked.png`。
- **残ることを確かめる。** `navigate_page 1 --type reload`、`take_snapshot 1`。名前が`いいね (<n+1>)`で`pressed`のまま。
- **外す (後始末を兼ねる)。** もう一度押す。名前が`いいね (<n>)`に戻り、`pressed`が消える。`likes-preview`を元の数に戻すため、この手順は省かない。途中の確かめで失敗して止めるときも、報告の前にボタンが`pressed`でないことを確かめ、`pressed`なら押して外す。外す前に`$S cleanup`しない。client IDはこのrunのChromeのlocalStorageにあり、消えると付けた1件は外せなくなる。
- **API で数を確かめる。** `curl -s "$PREVIEW/api/likes/angular-error-boundary"`が`{"count":<n>,"liked":false}`の形を返し、`<n>`が控えた元の数と同じである。違えば報告に書く。ただし、同じ時間に他の人が同じ記事を押していれば数は変わりうるので、その可能性も添える。

## Gotchas

- 本番 (`https://blog.lacolaco.net`) のボタンは押さない。本番のデータベースに書き込まれ、読者に見える数が変わる。
- 同じIPと記事へのPOSTは1秒に1回までで、超えると429になる。押す間に1秒以上空ける。
- POSTは`Content-Type: application/json`が無いとCloud Runが403を返す。curlでPOSTするときは付ける。ふつうはブラウザのボタンで操作する。
- client IDはlocalStorageにある。ブラウザのrunを作り直すと別の読者として数えられる。
- プレビューはPRが閉じると消える。開いているPRのプレビューを使い、そのPRの作者の検証と重ならないよう、付けた後は必ず外す。
- ボタンを押した直後は通信の完了まで数が変わらない。snapshotの前に1から2秒待つ。
