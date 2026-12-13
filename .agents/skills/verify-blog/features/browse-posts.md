# 記事を読む

読者はトップの新しい順の一覧から記事を開き、チャンネル (Code、Angular、Books、Thought、Life) やタグで一覧を絞り込む。記事のページでは本文、チャンネル、前後の記事への移動があり、英語版がある記事では日英を切り替えられる。

## Sub-features

- `browse-home`: トップに新しい順の記事の一覧が出る。
- `browse-channel`: チャンネルのナビゲーションで一覧を絞り込む。
- `browse-tags`: タグの一覧からタグごとの記事の一覧へ移る。
- `browse-post`: 一覧から記事のページを開き、題と本文が出る。
- `browse-post-nav`: 記事のページの前後の記事のリンクで移る。
- `browse-language`: 日英の両方がある記事で、言語を切り替える。

## How to get to it (user POV)

- トップ (`/`) の記事の題のリンクを押す。
- トップと記事のページの上にある`navigation "チャンネルナビゲーション"`のリンクを押す。
- ヘッダーの`link "Tags"`から、タグのリンクを押す。
- 記事のページの見出しの近くの`link "Read in English"` (英語版では`link "Read in 日本語"`) を押す。
- 記事のページの末尾の`navigation "記事ナビゲーション"`のリンクを押す。
- URLを直接開く (`/posts/<slug>`、`/posts/<slug>.en`、`/channels/<name>`、`/tags/<tag>`)。

## Driving it with stack.sh

Preconditions:

- `$S doctor $R`の全行が`ok`。`source "$R/state/env"`済み。
- 日英の両方がある公開済みの記事`angular-error-boundary` (題「Angular: Error Boundary解説」、英語版「Angular: Error Boundary Explained」) がCMSにあり、`content/cms`に写してある (最新にするには`pnpm cms:sync`。ローカルはWARP接続が必要)。
- `E=$R/evidence/browse && mkdir -p $E`。

- **トップ。** `$S browser $R navigate_page 1 --url "$SITE_URL/"`、`$S browser $R take_snapshot 1`。`main`の中に日付の文字列と記事の題のリンク (`url=".../posts/<slug>"`) が新しい順に並ぶ。
- **チャンネル。** `navigation "チャンネルナビゲーション"`の`link "Angular"`を`click`。URLが`$SITE_URL/channels/angular`になり、一覧に`link "Angular: Error Boundary解説"`があり、Lifeだけの記事は無い。同じナビゲーションの`link "RSS"`が`.../channels/angular.xml`に変わる。
- **記事を開く。** `link "Angular: Error Boundary解説"`を`click`。`heading "Angular: Error Boundary解説" level="1"`が出て、`link "Code"`と`link "Angular"` (チャンネル) がある。`take_snapshot 1 --filePath $E/post.aria.txt`、`take_screenshot 1 --filePath $E/post.png`。
- **英語へ切り替える。** `link "Read in English"`を`click`。URLが`$SITE_URL/posts/angular-error-boundary.en`になり、`evaluate_script "() => document.documentElement.lang" --pageId 1`が`"en"`、`link "Read in 日本語"`がある。
- **前後の記事。** 日本語の記事のページで`navigation "記事ナビゲーション"`の`link "次の記事: <題>"`か`link "前の記事: <題>"`を`click`。h1がその題になる。
- **タグ。** ヘッダーの`link "Tags"`を`click`。`heading "Tags" level="1"`の下に`link "<タグ名> (<件数>)"`が並ぶ。`link "AI (<件数>)"`を`click`するとURLが`$SITE_URL/tags/ai`になり、件数と同じ数の記事のリンクが並ぶ。

## Gotchas

- devサーバーは下書きも一覧に出す (`import.meta.env.MODE`がproductionでないため)。本番に出ない記事が見えても不具合ではない。
- 英語版の無い記事では`Read in English`のリンクは出ない。`/posts/<slug>.en`は404になる。英語版があるかは、CMSの記事に手書きの英語版 (`english`) があるか、`auto_translate`が`true`で翻訳があるか、または`/posts/<slug>.en`が200を返すかで確かめる。
- 英語の記事は英語のトップを持たない。英語の一覧は`/index.en.xml` (フィード) だけである。
- 一覧の先頭の記事と件数は記事の追加で変わる。特定の公開済みの記事で判定する。
- 記事のページの`button "いいね (0)"`は、ローカルではAPIが500を返すので数が0のままである ([likes.md](./likes.md))。
- 画像はCMSが`https://media.lacolaco.net/...`で配信する。devサーバーでも同じURLを参照し、`/cdn-cgi/image/`の変換が有効かは`media.lacolaco.net`のゾーン側で決まる。
- 初めて開くページはコンパイルで数秒かかる。`navigate_page`の完了を待ってからsnapshotを取る。
