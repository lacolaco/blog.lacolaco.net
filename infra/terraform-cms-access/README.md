# terraform-cms-access

ブログの`cms-sync`ワークフローがCMSのContent API (`https://cms.lacolaco.dev/content/*`) に到達するための、Cloudflare Accessのサービストークンを作り、GitHub Actionsに登録するモジュール。クラウドをまたぐ連携をコードに残し、後から構成を追えるようにする。

`infra/terraform/` (CIがapply) とは独立している。**apply はローカルだけで行う。state は GCS (`gs://blog-lacolaco-net-tfstate`の prefix `terraform-cms-access/state`) に置く。** CIでは`fmt`と`validate` (`init -backend=false`) だけを実行する。

## 作るもの

| リソース | 内容 |
|---|---|
| `cloudflare_zero_trust_access_service_token.blog_build` | ビルド用のサービストークン。有効期限は 1 年 |
| `cloudflare_zero_trust_access_policy.blog_build` | 上のトークンだけを通す再利用可能なポリシー (`non_identity`) |
| `github_actions_secret.cms_access_client_id` | `lacolaco/blog.lacolaco.net`の secret `CMS_ACCESS_CLIENT_ID` |
| `github_actions_secret.cms_access_client_secret` | 同 secret `CMS_ACCESS_CLIENT_SECRET` |
| `cloudflare_notification_policy.expiring_service_token` | 期限の近いサービストークンをメールで知らせる通知 |

CMSから記事を取得するビルド (content loader) は、この2つのsecretを`CF-Access-Client-Id`と`CF-Access-Client-Secret`のヘッダーで送る。

## CMS の Access アプリケーションへの付与

CMSのAccessアプリケーション (`lacolaco-cms`、ドメイン`cms.lacolaco.dev`) はblog-contentsのCMSの資源で、この構成の管理外である。そのため、ポリシーの付与はapplyの後に`cf zero-trust access applications update`で行う。アプリケーションの既存のポリシー (`private`) は残し、`terraform output -raw access_policy_id`のIDを最後の`precedence`で加える。

付与の後、次の2点を確かめる。

- サービストークンのヘッダーを付けた`GET https://cms.lacolaco.dev/content/posts`が、200で記事のJSONを返す。付与が外れるとAccessのログイン画面へリダイレクトされ、そこでも200が返るため、ステータスコードだけでは判定できない。
- ヘッダー無しの要求は、Accessのログインへの302を返す。

この付与はコードで管理していない。アプリケーションのポリシーを`cf`で更新するときは、このポリシーを一覧に残す。外れると、ビルドはCMSから記事を取得できずに失敗する。`check`ブロック`build_token_reaches_cms`が、`plan`と`apply`のたびにサービストークンで`/content/properties`を取得し、200で`tags`キーを持つJSONが返らなければ警告する。

## apply の手順

認証情報は、値をファイルに置かず環境変数で渡す。

| 対象 | 環境変数 | 値 |
|---|---|---|
| Cloudflare | `CLOUDFLARE_API_TOKEN` | `cf auth login`の OAuth トークン。スコープにサービストークンと Access ポリシーの書き込みを含むため、ダッシュボードで一時トークンを作らずに済む |
| GitHub | `GITHUB_TOKEN` | `gh auth token` (`repo`スコープ) |
| 通知 | `TF_VAR_notification_email` | 期限の通知の宛先。公開リポジトリに置かないため既定値を持たない |
| GCS | `GOOGLE_CLOUD_QUOTA_PROJECT` | gcloud の ADC の quota project が別のプロジェクトのときだけ`blog-lacolaco-net` |

```bash
cd infra/terraform-cms-access
terraform init
terraform plan
terraform apply
```

OAuthトークンは短時間で失効する。失効したら`cf auth whoami`で更新してから渡し直す。トークンのsecretは出力しない。

## 有効期限とローテーション

- サービストークンの有効期限は作成から1年である。`time_rotating.blog_build_token`が作成から300日で期限に達し、その後の最初の`plan`で置き換えが提案される。`replace_triggered_by`により、トークンも作り直されてGitHubのsecretも更新される。`create_before_destroy`により、新しいトークンとsecretを用意してから古いトークンを削除する。
- 置き換えるとトークンのIDが変わり、ポリシーの`include`も更新される。ポリシーのIDは変わらないため、アプリケーションへの付与はやり直さなくてよい。
- applyを忘れたまま期限が近づくと、`expiring_service_token_alert`の通知がメールで届く。
- 手動で今すぐ更新するときは`terraform apply -replace=time_rotating.blog_build_token`を実行する。

## state を紛失したとき

- サービストークンのsecretは取り込めない。古いトークンを`cf zero-trust access service-tokens delete`で削除し、applyで作り直す。
- ポリシーは`terraform import cloudflare_zero_trust_access_policy.blog_build '<account_id>/<policy_id>'`で取り込める。
- GitHubのsecretは同名のものがあるとapplyが失敗する場合がある。そのときは先に削除する。
