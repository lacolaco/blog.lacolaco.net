# フィードと配信用の形式

読者や他のサービスは、RSS (サイト全体、言語別、チャンネル別、タグ別、全文版)、記事のMarkdown版、SNSで共有したときのOG画像をURLで受け取る。どれもブラウザの操作ではなくHTTPの応答で確かめる。

## Sub-features

- `feed-site`: サイト全体のRSS (`/index.xml`、全文版`/index.full.xml`、英語`/index.en.xml`)。
- `feed-channel`: チャンネル別のRSS (`/channels/<name>.xml`)。
- `feed-tag`: タグ別のRSS (`/tags/<tag>.xml`)。
- `post-markdown`: 記事のMarkdown版 (`/posts/<slug>.md`、英語`/posts/<slug>.en.md`)。
- `og-image`: 記事のOG画像 (`/og/<slug>.png`、英語`/og/<slug>.en.png`)。

## How to get to it (user POV)

- トップとチャンネルのページの`link "RSS"`、フッターの`link "RSS"`。
- フィードリーダーやLLMのツールがURLを直接読む。
- 記事のページの`<meta property="og:image">`をSNSが読む。

## Driving it with stack.sh

Preconditions:

- `$S doctor $R`の全行が`ok`。`source "$R/state/env"`済み。
- `E=$R/evidence/feeds && mkdir -p $E`。

- **サイトの RSS。** `curl -s -D $E/index.headers -o $E/index.xml "$SITE_URL/index.xml"`。状態200、`content-type: application/xml`、`grep -o '<item>' $E/index.xml | wc -l`が0より大きい。全文版と英語版も同じ形で、英語版のitemのlinkは`.en`で終わる。
- **チャンネルの RSS。** トップで`link "Angular"`を押した後の`link "RSS"`のURL (`$SITE_URL/channels/angular.xml`) を`curl`。200で、itemがAngularのチャンネルの記事だけ。
- **記事のMarkdown。** `curl -s -D $E/post.md.headers -o $E/post.md "$SITE_URL/posts/angular-error-boundary.md"`。`content-type: text/markdown; charset=utf-8`で、本文に記事の題がある。
- **OG 画像。** 記事のページのmetaからURLを取り、そのURLを取得する。`curl -s "$SITE_URL/posts/angular-error-boundary" | grep -o '<meta property="og:image" content="[^"]*"'`が`$SITE_URL/og/angular-error-boundary.png?t=<数字>`を返す。そのURLを`curl -s -o $E/og.png -w '%{http_code} %{content_type}\n' '<URL>'`で取り、`200 image/png`で、`$E/og.png`を画像として開くと題が描かれている。

## Gotchas

- metaの`og:image`は要求を受けたオリジンで出る (ローカルでは`$SITE_URL`)。一方、RSSのlinkは常に本番のオリジン (`https://blog.lacolaco.net/...`) で出る。RSSのlinkをたどって本番を取得しない。
- RSSは1行のXMLなので、`grep -c`はitemの数ではなく1を返す。`grep -o '<item>' | wc -l`で数える。
- devサーバーは下書きもフィードに入れる。本番のフィードに出る記事の集合とは一致しない。
- OG画像は要求のたびに生成するので、初回は数秒かかる。本番ではCloudflareのCDNがキャッシュするが、ローカルでは関係しない。
- 存在しないslugのMarkdown版とOG画像は404になる。
