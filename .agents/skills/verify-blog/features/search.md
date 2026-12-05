# サイト内検索

読者はヘッダーの検索ボタンかCtrl/Cmd+Kでモーダルを開き、語を入れると、ページの言語の記事が関連度順に並ぶ。結果を選ぶと記事のページへ移り、一致が無いときと検索に失敗したときは、それぞれ別の文言が出る。検索はサイトから検索API (`/api/search`) を呼んで行い、ローカルではこのrunのWorkerに届く。

## Sub-features

- `search-open-button`: ヘッダーの検索ボタンでモーダルを開く。
- `search-open-keyboard`: Ctrl/Cmd+Kでモーダルを開く。
- `search-match`: 語に一致する記事が件数の文言とともに並ぶ。
- `search-open-result`: 結果を選ぶと記事のページへ移る。
- `search-empty`: 一致が無いと0件の文言が出る。
- `search-clear`: クリアで入力と結果が消える。
- `search-close`: Escでモーダルが閉じる。
- `search-en`: 英語のページでは英語の記事だけを英語のUIで探す。

## How to get to it (user POV)

- ヘッダーの虫眼鏡のボタン (`button "検索"`、英語のページでは`button "Search"`) を押す。
- 入力欄の外でCtrl+K (macOSではCmd+K) を押す。

## Driving it with stack.sh

Preconditions:

- `$S doctor $R`の全行が`ok`。特に「worker index answers 'Angular' with hits」。
- `source "$R/state/env"`済み。
- 公開済みの記事`angular-signal-forms-prototype` (題「AngularのSignal Forms（プロトタイプ）をチラ見する」) と、日英の両方がある`angular-error-boundary`がCMSにあり、devサーバーが`astro sync`の度にContent APIから取る。
- 状態の文言を待つ式を変数に入れておく。

```bash
WAIT_STATUS='async () => { for (let i = 0; i < 50; i++) { const t = document.querySelector(".ss-status")?.textContent ?? ""; const q = document.querySelector(".ss-input")?.value ?? ""; if (t && !t.includes("…") && t.includes(q)) return t; await new Promise(r => setTimeout(r, 100)); } return "TIMEOUT"; }'
E=$R/evidence/search && mkdir -p $E
```

- **ボタンで開く。** トップを開き、検索ボタンを押す。`$S browser $R navigate_page 1 --url "$SITE_URL/"`、`$S browser $R take_snapshot 1`で`button "検索"`のuidを取り、`$S browser $R click 1 <uid> --includeSnapshot true`。`dialog "サイト内検索" modal`が出て、その中の`combobox "記事を検索"`が`focused`。
- **語で探す。** `Signal Forms`と入れる。`$S browser $R type_text 1 "Signal Forms"`、`$S browser $R evaluate_script "$WAIT_STATUS" --pageId 1`。返り値が`「Signal Forms」の検索結果 <N> 件` (N > 0) で、snapshotの`listbox "検索結果"`に`option "AngularのSignal Forms（プロトタイプ）をチラ見する"`がある。
- **検索 API を通ったことを残す。** `$S browser $R list_network_requests 1 --resourceTypes fetch > $E/network.txt`。`GET $WORKER_URL/api/search?q=Signal%20Forms&locale=ja [200]`の行がある。
- **結果の証跡。** `$S browser $R take_snapshot 1 --filePath $E/results.aria.txt`、`$S browser $R take_screenshot 1 --filePath $E/results.png`。
- **結果から記事へ移る。** 下矢印で先頭を選び、Enterを押す。`$S browser $R press_key 1 ArrowDown`、`$S browser $R press_key 1 Enter`、`$S browser $R evaluate_script "() => ({ url: location.href, h1: document.querySelector('h1')?.textContent?.trim() })" --pageId 1 > $E/opened.txt`。URLが`$SITE_URL/posts/`で始まり、h1が選んだ結果の題と同じ。クリックで移るときは`click 1 <option の uid>`。
- **キーボードで開く。** 記事のページで`$S browser $R press_key 1 "Control+k"`。`dialog "サイト内検索" modal`が出る。ページを移ると入力は空に戻る (同じページで閉じて開き直したときだけ語と結果が残る)。
- **0 件。** 入力欄が空の状態で存在しない語を入れる。入力が残っていれば先に`button "クリア"`を`click`する。`$S browser $R type_text 1 "zzqqxxnomatch"`、`evaluate_script "$WAIT_STATUS"`。返り値が`「zzqqxxnomatch」に一致する記事はありません`。
- **クリア。** `button "クリア"`を`click 1 <uid> --includeSnapshot true`。comboboxの`value`が消え、`listbox "検索結果"`にoptionが無く、`button "クリア"`も消える。
- **閉じる。** `$S browser $R press_key 1 Escape --includeSnapshot true`。snapshotに`dialog`が無い。
- **英語のページ。** `$S browser $R navigate_page 1 --url "$SITE_URL/posts/angular-error-boundary.en"`、`press_key 1 "Control+k"`。`dialog "Search the site"`と`combobox "Search posts"`が出る。`type_text 1 "error boundary"`、`evaluate_script "$WAIT_STATUS"`が`<N> results for "error boundary"`を返し、optionの名前の末尾に`EN`が付く。要求は`locale=en`である。

## Gotchas

- 入力から要求までに200 msの待ちがある。固定のsleepではなく`$WAIT_STATUS`で文言を待つ。
- `$WAIT_STATUS`は、入力欄の語を含み、読み込み中の「…」が無い文言になるまで待つ。前の語の文言は返さない。
- 状態の読み上げ用の`status`の中身は400 ms遅れて更新される。直前の文言がsnapshotに残って見えることがある。判定は`.ss-status`の文言 (`$WAIT_STATUS`の返り値) で行う。
- Ctrl/Cmd+Kは入力欄、テキストエリア、contenteditableにフォーカスがあるときはモーダルを開かない。
- Enterは、矢印で結果を選んでいないときは何もしない (先頭へ勝手に移らない)。
- 結果の件数と並びは記事の追加で変わる。特定の公開済みの記事が含まれることと、件数が0より大きいことで判定する。devサーバーの索引には下書きも入る。
- `「…」の検索結果`ではなく`検索に失敗しました…`が出たらWorkerかCORSの問題。`$S doctor $R`のCORSと索引の行を見る。サイトを`--port`を変えて起動し直した場合は、Workerの許可するオリジンも変わるので、`launch`からやり直す。
- 本番の検索 (`blog.lacolaco.net/api/search`) には要求を送らない。サイトの`data-endpoint`が`$WORKER_URL/api/search`であることはdoctorが確かめている。
