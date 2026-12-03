# AGENTS.md

---
## 🚨 CRITICAL RULES (STOP IF VIOLATED)
---

These 3 rules are NON-NEGOTIABLE. Violating any = STOP and reassess.

### 1. Pre-Commit Review Gate

**TRIGGER**: After lint/format/build pass, BEFORE `git commit`

For significant changes (new features, refactoring, multi-file, CI/CD workflow, deployment configuration):
1. Run コードレビュー (Claude Code ではビルトイン `/code-review`、既定 `medium`)
2. Fix all findings
3. Run コードレビュー AGAIN to verify
4. Only then commit

重い PR や設計変更が大きいときは、 ユーザーが手でより深いクラウド実行のレビューを重ねる (Claude Code では `/code-review ultra`。user-triggered で課金される)。

**"lint/build passed" ≠ "ready to commit"**

**実行タイミング**: PR lifecycle等のワークフローでも、コミット直前に必ず実行する。ワークフローのコミットステップの一部として扱え。

### 2. Deletion Requires Explicit Approval
NEVER delete files/directories without user saying "yes, delete".
- "Check compatibility" ≠ permission to delete
- Show what will be deleted → Wait for approval → Then delete
- **working tree に既に存在する削除済みファイルも例外ではない**。前のセッション・他プロセスが削除した状態は「承認済み」を意味しない。commit 前にユーザーに削除是非を確認せよ

### 2c. Commit は Branch 目的と整合させろ

`git commit` 実行前に、現在の branch 名から推測される目的と staged changes の内容が一致するか必ず検証せよ。
- branch 名 `feat/X` → X 機能に関する変更のみコミット
- 関係ない変更が working tree にある場合 → main から別 branch を切るか、stash して分離してからコミット
- 「working tree にあるから」を理由に異種関心を 1 commit に同居させるな
- conventional commit の type と branch prefix が不整合 (例: `feat/*` branch に `chore:` commit) なら STOP

### 2d. Merge は user 明示指示必須。Push までは不可分

`gh pr merge` (main への取り込み) は user の明示指示なしに実行禁止。skill / agent の自走範囲に merge は含まれない。retrospective skill の "commit and push" は文字通り push まで。

merge を除いた以下は 1 単位として実行 (途中で止めるな):
1. commit
2. push
3. PR が未作成なら作成
4. `gh pr checks --watch` をバックグラウンドで起動
5. CI 完了 + code-review 確認 → 完了報告

### 2b. Notion-Sourced Content (.md / .en.md) は編集しない

`content/notion/**` (記事 .md / .en.md / propertyOutputs JSON) への編集 (Edit/Write 相当) は、Claude Code では `tools/protect-notion-content.sh` PreToolUse hook が自動ブロックする (`.claude/settings.json` で登録)。他のハーネスにはこのフックが無いので、自分で編集しないよう守れ。Notion 由来生成物の配置は以前 `src/content/post/notion/` だったが現在は `content/notion/` に移動済み (旧パスへ戻すレビュー指摘は方向逆転の誤認 — `content/notion/` が正しい現状)。原則:

- `.md` (Notion → notion-sync) の問題 → **Notion で修正依頼**。勝手に直さない
- `.en.md` (auto-translate 生成) の問題 → `tools/auto-translate/` パイプライン (prompt / proofreader / validator) で対応
- **`.en.md` は拡張子だけでは出自を判別できない**。Notion 上の en ページ (locale=en) も `<slug>.en.md` として sync される。判定は frontmatter の `auto_translated_from` (auto-translate 生成物) と `manifest.json` の `filePath` (notion-sync 由来)。`notion_url` は `buildEnFrontmatter` が ja から複製するので判定に使えない
- **auto-translate のスコープは `content/notion/posts/` のみ**。直接執筆 (`content/posts/`) は対象外で、英訳が必要なら手書きで `<slug>.en.md` を置く (auto-translate は手動 en を `protect-manual` ロジックで上書きしない)
- **sync-with-notion への force-push は sync workflow の正常動作**。「自分の修正が消された」と誤認して再 push せず、`origin/sync-with-notion` を fetch して**新しい真実として再観測**してから動く
- **自動ワークフロー (auto-translate, sync-with-notion, deploy 等) を実行・待機した後は、次の行動の前に実際の状態を確認せよ**。ワークフロー成功 ≠ 手動対応が必要。content-only PR は ci.yml の auto-merge ゲートで自動マージされる (auto-translate PR は content-review なしで通る)。確認コマンド: `gh pr list --state merged --search "auto-translate" --limit 3` / `gh pr view <PR> --json state,mergedAt`。推測でリトライするな

### 3. TDD is Mandatory
Kent Beck style. Tests = spec. Fix implementation, not tests.
- 設計フェーズで検証方法を自然言語ではなく実行可能なテストコードとして書け
- テストは機能レベルで書け。「変更後に何が存在し、何が存在しないか」を両方定義しろ
- テストはデータの発生源で検証しろ。下流（表示層、API層）で検証するな
- 全テストがfailすることを確認してから実装を始めろ
- 全テストがpassしたら実装完了
- CIに置くテストは、仕様として今後も意味を持つものだけにしろ。一回限りの確認（ビルド成果物に特定の文字列があるか、消したものが残っていないか等）はテストにせず、確認結果をPR本文に書け
- ソースのテストのためにビルドを前置するな。テストはビルドなしで実行できる形（ソースやcontentを直接読む）で書け

失敗例（#1367 Channel再設計）:
- ❌ 自然言語の検証項目「Channelページに記事が表示されること」→ 昇格タグの除去漏れを検出できなかった
- ❌ getTags()の戻り値をフィルタするテスト → 表示層のテストでありNotionデータの問題を検出できない
- ✅ markdownのfrontmatterにAngularタグが存在しないことを検証するテスト → データ発生源で検証、表示フィルタでは通らない

---
## Project Info
---

### Stack
- Astro 7.x blog, Notion CMS, bilingual (ja/en)
- Node.jsは.node-version、pnpmはpackage.jsonのpackageManagerに固定。TS strict
- Astro 7.x+React, Tailwind 4.x
- GCP: Cloud Run
- Cloudflare: R2 (画像CDN), CDN (OG画像キャッシュ)

### Commands
```
pnpm dev          # dev server (USE THIS for iteration)
pnpm build        # production build
pnpm lint         # mandatory pre-commit
pnpm format       # mandatory pre-commit
pnpm test:tools   # all tests
pnpm test:libs    # library tests
```

### Caveats
- `.astro/data-store.json`: Astroのコンテンツキャッシュ。remarkプラグイン等のビルドパイプライン変更時は削除してdevサーバーを再起動しないと反映されない

### Architecture
- Content: Notion→notion-sync→content/notion/posts/*.md (**DO NOT EDIT**)。直接執筆は content/posts/*.md。
- Collection: posts/postsEn は両ツリーを 1 collection に束ねる (src/content.config.ts, base='content')。slug 衝突は queryAvailablePosts が build 時に throw。
- Images: public/images/{slug}/ → R2 CDN経由で配信 (**DO NOT EDIT**)
- Components: .astro (static) / .tsx (interactive)
- i18n: `<slug>.md` (ja), `<slug>.en.md` (en)

### Key Directories
- src/components/: UI components
- src/libs/: internal libraries
- src/pages/: routes, API, OG generation
- tools/: build tools (notion-sync, remark-embed)

---
## Standard Procedures
---

### UI変更の動作確認
- UI変更は必ず自分でブラウザ確認（Chrome DevTools MCP等）まで完了させること
- 自分の検証をユーザーに委ねるな。検証を済ませずに「確認してください」と頼むのは禁止。検証後にユーザーの了承を得る手順は下の「PRを作る前に」の項に従う
- スクリーンショットは必ず`/private/tmp/`へファイルとして保存し、パスをユーザーに伝えること。保存先を指定せずに撮影した画像はユーザーに表示されない (Chrome DevTools MCP の `take_screenshot` なら `filePath` を指定する)
- 変更前後の比較が必要な場合は、変更前のスクリーンショットも保存してから変更を適用すること
- **未完成品を提示するな。提示は完了宣言と同義**。セルフレビューで発見可能な問題を残したまま見せると信頼を失う。DevToolsの数値一致だけでなくレンダリング結果（font-smoothing、line-height等の視覚的影響）まで検証してから提示せよ
- **UI変更はPRを作る前にユーザーにローカルで確認させろ**。自分の検証が済んだらdevサーバーのURLを渡し、ユーザーの了承を得てからコミット・PR作成へ進む。§2d の commit→PR の不可分性はこの了承の後から始まる
- **ビューポート設定**: DevToolsパネル分ビューポートが狭くならない手段（エミュレーションのviewport指定）を使用すること。ウィンドウ/ページのリサイズはDevToolsパネル分ビューポートが狭くなる (Chrome DevTools MCP なら `emulate` の `viewport` パラメータを使い、`resize_page` は使わない)
- **全幅検証必須**: UI変更後は最低4幅（375px, 768px, 1024px, 1440px）で確認せよ。1幅だけの確認は検証ではない。変更したコンポーネントだけでなく、それを使う全ページで確認する
- **定量計測必須**: 変更が影響する品質指標（CLS, LCP, アクセシビリティ等）は目視ではなくツール（Lighthouse, Performance trace等）で計測せよ。スクリーンショットは定量計測の代替にならない

### クリーンアップ
- 自分が生成したファイル（スクリーンショット、一時ファイル等）はタスク完了時に必ず削除せよ。放置するな
- 長時間実行コマンド（CI watch、devサーバー等）は常にバックグラウンド実行 (Claude Code では `run_in_background`) で行うこと

### Error Handling
- ANY error = STOP immediately, analyze, report to user
- NEVER chain failed attempts
- **ツール拒否は診断情報である**。同じコマンドの再試行もユーザーへの委譲も正しい対応ではない。拒否の原因を特定し、原因を除去したコマンドで再試行せよ
- NEVER use workarounds (it.skip, eslint-disable)
- Test failures after your changes = assume your fault until proven otherwise

### ドキュメント精読
- ユーザーが「読め」と指示したドキュメントは**ファイル読み取りツールで全文取得**してから行動する。grepでの部分検索は精読の代替にならない
- **メジャーバージョンアップ時は旧知識を全て捨てろ**。新バージョンのREADME/CHANGELOG/Migration Guideを先に読むまで、旧知識に基づく行動（issue作成、方針決定、コード変更）を一切禁止

### 既存コードの修正ルール
- **修正前に「このコードが今も必要か」を `git log -- <file>` で問え**。バグ修正タスクでもファイル導入経緯と関連 PR を読み、ワンタイム性 (migration スクリプトの残骸、廃止 feature の遺物、Red phase で導入された後に役割を終えた spec 等) を疑う。存在意義の検証は設計意図の検証より先
- **既存コードの設計意図を問え**。「なぜそうなっているか」が不明なまま修正するな。根拠がレファレンスに基づくか、根拠がないかで対応が変わる
- 根拠不明の設計を表面的な修正（コメント追加等）で済ませない。根拠を確認し、正当ならそのまま、不当なら根本から修正する
- **既存の動作を変更する前に、構成要素間の依存関係を分析せよ**。1つの要素だけ変えて「うまくいくか試す」のは設計ではなく試行錯誤。全組み合わせの挙動を事前に把握してから変更する

### Before Implementation
0. **新規インフラ・サービスの導入は「提案→PO承認→実行」の順序を厳守**。承認前のタスク作成・ブランチ作成・実装着手は禁止。提案は制約分析+推奨1つの形式で行い、選択肢の羅列はしない。**提案した制約（「カスタムコード不要」等）は実装を拘束する。実装時に矛盾が生じたら暗黙に方針変更せず、提案を撤回して再承認を得ろ**
1. **外部サービス・APIの機能可否を推測で断定するな**。「使えない」「できない」と回答する前に実際にリクエストして確認しろ。推測は検証の代替にならない
1. **環境差・バージョン差・CIだけで再現する挙動を「仕様」と推測で断定するな**。判断前に上流の issue / PR / changelog を必ず当たれ。二次情報（公式設定ドキュメントの解釈・記憶・他サイトの解説）を一次情報の代替にするな。「同じバージョンなのに環境で挙動が違う」「lockfile / cache が予期せず変わる」は既知バグの兆候として最初に疑え
1. **「即時対応」と「根本対応」を分けて両方 push するな**。根本対応の方針が一次情報で確定するまで即時対応の push を保留しろ。根本が変われば即時対応の push が無駄になり、push 済みの即時対応に引きずられて根本判断が歪む
2. **変更の影響範囲を設計フェーズで網羅的に列挙せよ**。1つの側面（例: 表示サイズ）だけで設計に入るな。関連する全側面（パフォーマンス、CLS、アクセシビリティ、既存機能との互換性、キャッシュ等）を初期設計で洗い出してから着手する。UIに限らない: 計測・分析基盤なら指標次元（PV/UU/セッション）とプライバシー表記、データ蓄積なら遡及可否・保持期間もこの列挙の対象
3. 変更の期待結果をテストコードで書け（何が存在し、何が存在しないか）
4. テストを実行して全て失敗することを確認しろ
5. Search for similar existing code (Glob/Grep)
6. Check if library/pattern already exists
7. Read similar implementations first. **類似要素が既にあるなら、そのパターンとの一貫性を検証せよ。差異があれば問題として認識し、パターンに合わせるか根拠を示せ**
8. テストを通す実装を書け
9. **変換・生成ロジックは実データで入出力を検証せよ**。型チェックやビルド成功は変換の正しさを保証しない。**デプロイ先環境（Cloud Run等）での実行コンテキスト（env var、ヘッダー、認証）はローカルと異なる。プレビュー/本番デプロイ後にAPIレベルの動作確認を必ず実施せよ**
10. **仕様書（モックアップ・デザインカンプ・APIスキーマ等）が存在する場合、全プロパティを抽出し実装対象との対応表を作成してから着手せよ**。部分参照で「だいたいこう」で実装に入るな
11. **CSSフレームワーク（Tailwind等）の出力値を暗黙に前提とするな**。DevToolsで実測してから設計判断する。特にメジャーバージョン間で出力が変わる（例: Tailwind 4のoklch色空間、text-smの暗黙line-height）
12. **既存CSSフレームワークとカスタムデザインが衝突する場合、フレームワークの上書き（lg:等）より、カスタムCSS（data属性セレクタ等）で直接記述せよ**。上書きチェーンは予測不能な副作用を生む
13. **インフラ成果物（IaC、ワークフロー定義等）をリポジトリに追加する場合、CI/CDデプロイステップを同一PRに含めよ**。設定ファイルだけ置いてデプロイパイプラインがないのは未完成
14. **クロスクラウドの連携（あるサービスで作った認証情報を別のサービスへ登録する等）は手作業で作らず、IaCでコード化せよ**。手作業の連携は、あとから構成を追えなくなる。CIに強い権限を置けない部分は別のルートモジュールに分け、ローカルでapplyしてよい（13の例外）。その場合はapplyの手順とstateの扱いをそのディレクトリのREADMEに書け（例: `infra/terraform-credentials/`）
15. **非自明な技術判断の根拠は、消すと誤った変更を招く理由だけを、コメント1行で書け**。「なぜprocess.envか」「なぜContent-Typeが必要か」等、レビュアーが同じ問題を再発見して指摘させないために書く。コードから読み取れる内容、背景の説明、検証の経緯と結果、参照の羅列はコメントに書かず、PR本文に書く
16. **アルゴリズム（検索、スニペット、ハイライト、ランキング等）を自作するな。使っている基盤の標準機能と、確立された手法に従え**。自作は境界条件の誤りを持ち込み、検証の費用も増える。標準機能で要件を満たせないときは、自作する前に理由を示して承認を得ろ
17. **運用の手順に、人がダッシュボードで認証情報を作る操作を入れるな**。applyやデプロイは、CIの認証情報か、ログイン済みのCLI（例: `cf auth login`、`gcloud`）で完結させよ（例: `infra/terraform-logpush/`）。手作業の認証情報は手間が増え、保管とローテーションも人に残る。`infra/terraform-credentials/` の一時トークンの手順は、この規則より前からある例外で、なくす作業はLACO-685で扱う
18. **ブログが自分で集めるデータは、BigQueryのデータセット `blog_analytics`（GCPプロジェクト `blog-lacolaco-net`）に置け。用途ごとにデータセットを作るな**。用途で分けると、参照の承認と権限がデータセットの数だけ増える

### UI設計の原則
- **レファレンス駆動設計**: UIの設計値は自分で決めない。レファレンスサイトの実測値（DevToolsで取得）をベースに設計する。「だいたい合っている」は許容しない
- **設計→実装の順序を破らない**: 情報設計→数値仕様→承認が完了するまでコードに触れるな。設計がうまくいかないことは実装をスキップする理由にならない
- **変更は全体に適用する**: 1箇所の修正が成立したら、同じ原則が適用される全箇所を即座に洗い出して一括修正する。「指摘されたら直す」は手抜き
- **PC/SPは同一設計の適応**: PCとSPで別々にデザインしない。共通の情報構造を先に決め、PC/SPはそのレスポンシブ適応として設計する。構造が異なる場合は設計の誤り
- **品質検証はレファレンスとの差分比較**: 「自分の目で見て良いと思う」は検証ではない。レファレンスと自分の実装を並べ、全要素の位置・サイズ・余白・色を数値で比較して初めて検証になる
- **ユーザーのUI指摘は文脈で解釈する**: 抽象的な用語（「中央揃え」等）を技術用語に短絡変換しない。「その人が今見ている画面で何が期待と違うか」を考え、スクリーンショットを拡大して視覚的に確認してから対応する

### CIレビュー指摘への対応（必須）
- push後、CI code-reviewが完了したら**必ずレビューbodyの指摘を全件読み、全件対応**せよ
- **pushするたびにレビューは新規生成される。前回のレビュー結果は無効**。CI完了後は `./tools/get-latest-review.sh <PR番号>` で現在のHEADに対応するレビューを取得せよ。記憶の中のレビュー結果で作業するな
- 「軽微な指摘」でも無視するな。全件修正するか、修正しない場合はユーザーに判断を仰げ
- **自分の判断で「対応不要」と決めることは禁止**。対応不要の判断はユーザーのみが行える
- **レビューの評価文面を鵜呑みにするな**。「正しい」「問題ない」と書かれていても、指摘対象のコードパスを具体的な入力値（境界値: 0, null, 空文字列等）でトレースして挙動を検証せよ
- CIレビューは指摘ゼロの場合のみapprove・pass。指摘ありの場合はrequest-changes・failでブロックされる。全件解消するまでCIは通らない

### CI失敗時のログ確認（必須）
- CI失敗時は**必ずエラーログを確認してから修正**せよ。推測で修正するな
- **ログを見ずに推測で修正を繰り返すことは禁止**
- ログ確認方法:
  ```bash
  # JAVA_TOOL_OPTIONSからegress proxyを設定してGitHub APIにアクセス
  PROXY_USER=$(echo "$JAVA_TOOL_OPTIONS" | grep -oP '(?<=Dhttps.proxyUser=)[^ ]+')
  PROXY_PASS=$(echo "$JAVA_TOOL_OPTIONS" | grep -oP '(?<=Dhttps.proxyPassword=)[^ ]+')
  PROXY_HOST=$(echo "$JAVA_TOOL_OPTIONS" | grep -oP '(?<=Dhttps.proxyHost=)[^ ]+')
  PROXY_PORT=$(echo "$JAVA_TOOL_OPTIONS" | grep -oP '(?<=Dhttps.proxyPort=)[^ ]+')
  export https_proxy="http://${PROXY_USER}:${PROXY_PASS}@${PROXY_HOST}:${PROXY_PORT}"

  # check run IDはGitHub MCP (pull_request_readのget_check_runs) や gh CLI で取得
  curl -s "https://api.github.com/repos/lacolaco/blog.lacolaco.net/check-runs/{job_id}/annotations" \
    -H "Accept: application/vnd.github+json"
  ```
- CIステップにデバッグ出力を追加した場合、修正完了後に必ず削除してci.ymlをmainと同一に戻せ

### PRのマージ順序
- **デプロイ時の依存関係でマージ順序を決定せよ**。実装着手順序とマージ順序は異なる。環境変数・インフラ設定は、それを使うコードより先にマージ・デプロイする。「コードがデプロイされた時点で依存リソースが存在するか」を基準にする

### Git Operations
- commit→push→PR→CI watch の不可分性は CRITICAL RULES §2d を参照
- branch 目的と staged changes の整合性検査は CRITICAL RULES §2c を参照
- **PRマージ時に`--delete-branch`を付けるな**。リモートブランチはマージ後に自動削除される（GitHub設定）
- NEVER `git reset --hard` with uncommitted changes you need
- **push前に`git fetch origin main`してブランチがmainの最新に追従しているか確認せよ**。outdatedなブランチをpushするな
- pushするとCIは再実行される。古いCI watchの結果は無効
- push後は必ず `gh pr checks --watch` をバックグラウンドで新たに開始せよ。完了したらユーザーに報告すること。CIの開始にはラグがあるため `sleep 15 &&` を前置する

### Tool Usage Priority
1. IDE diagnostics (for errors)
2. Dedicated file read/edit tools (for files)
3. Shell (last resort, NOT for file editing)

### When User Corrects You
1. 即座にAGENTS.mdに反映せよ。口頭宣言（「今後は〜します」）は学習ではない。AGENTS.mdに書いて初めて学習
2. AGENTS.mdを変更したらコミット→push→CI watchまで一気に実行せよ。途中で止めるな
3. 同じパターンがこのセッション内で再発していないか確認
4. **AGENTS.mdルール追加は最後の手段**。まず決定論的ガードレール（CI, hook, lint, スクリプト）で対策せよ。プロセスルールは破られる
5. 2回以上同じ指摘を受けた場合: STOP して原因分析

---
## Reference (Look Up When Needed)
---

### Package Management
- Only update explicitly requested packages
- `pnpm add` for runtime, `pnpm add -D` for dev
- Check package.json before adding

### Library Investigation
Before implementing with external libraries:
1. Check latest version/changelog
2. Respect library abstractions (don't bypass)
3. Upgrade before custom implementation

### File Editing
- Read file before editing/writing
- Match existing patterns (language, format, structure)
- Use the dedicated file edit tool, not shell sed/awk

### Agent Outputs
- Never trust without verification
- Read actual files to confirm claims
- Verify before proceeding with agent's plan

### Code Style
- NO `as any`
- Comments in Japanese
- Conventional Commits format
- No emojis unless requested

---
## Feature Documentation
---

### AI Summarizer
- Chrome Summarizer API (Chrome 138+)
- Components: ArticleSummarizer.tsx, src/libs/summarizer/
- Analytics: summarize_start, summarize_complete, summarize_error

### TTS Read-Aloud
- Web Speech API (SpeechSynthesis)
- Components: TTSControls.tsx, src/libs/tts/
- Analytics: tts_start, tts_complete, tts_error

### Auto-translate (ja → en)
- `content/notion/posts/*.md` 変更時に auto-translate.yml が起動し、EN版を生成して固定ブランチ `auto-translate` に force-push
- content-only PR は ci.yml の auto-merge ゲートで自動マージされる（条件は ci.yml 冒頭コメント参照）
- **auto-translate PR に content-review は走らない**。翻訳ループ (`translator.ts`) が structure-validator + proofreader + retry を通し、恒久的に失敗した訳は書き出さず既存 `.en.md` を保持するため、CI 側の重複レビューを外している。auto-merge は content-review なしで成立する
- 本文未変更でもフロントマター差分 (channels 等) があれば `frontmatter-only` で EN 版を更新する
- **URL 置換後処理** (tools/auto-translate/url-replacer.ts): 翻訳後の en 本文の日本語向けURLを英語サイトのURLへ置換する (angular.jp→angular.dev、MDN /ja/→/en-US/)
- 置換ルールの追加は `UrlReplacer` を 1 つ書いて `defaultUrlReplacers` に足す。ドメイン判定系 replacer のテストには大文字混在ドメインのケースを必ず含める (hostname は URL パースで小文字に正規化されるが、置換は原文文字列に対して行うため不整合が起きやすい)
- 置換は決定的・冪等で、キャッシュヒット経路にも適用される。**ルール追加・変更時に PROMPT_VERSION を上げる必要はない** (LLM 再翻訳なしで既存 .en.md へ反映される)
- **ja ソース側では置換しない**。en 出力への後処理のみ

### Search API (Cloudflare Workers)
- `tools/search-worker/`: Worker `blog-search` + Durable Object (SQLite FTS5 trigram)。詳細は `tools/search-worker/README.md`
- `GET /api/search?q=&locale=` は本番ルート `blog.lacolaco.net/api/search*` で Worker に向く。Cloud Run の他の `/api/*` には影響しない
- 索引はデプロイのたびに全件入れ替える (ビルドの `dist/client/search-docs.json` を CI が送る)。PR は Workers Previews (`pr-<番号>`) で本番と別の索引を持つ
- 品質は `tools/search-worker/search.spec.ts` (`pnpm test:tools`、ビルド不要) で検証する
- デプロイと Preview の操作は `wrangler` を使う (`cf` は Preview の削除ができず、直下に Astro があるこのリポジトリでは `astro build` を実行してしまう)

### Image CDN (Cloudflare R2)
- 画像はビルド時にR2 CDN URLに書き換え
- tools/rehype-image-cdn/: 画像CDN URL変換・srcset/width/height付与rehypeプラグイン
- tools/r2-sync/: R2へのアップロードスクリプト
- 環境変数: IMAGE_CDN_BASE_URL
- Dockerイメージから画像除外（.dockerignore）

### Deployment
- GCP Cloud Run via GitHub Actions
- Production: main→deploy-production.yml
- Preview: PR→deploy-preview.yml
- 画像同期: sync-with-notion.yml→R2
