data "cloudflare_zone" "this" {
  filter = {
    name = var.zone_name
  }
}

locals {
  cloudflare_account_id = data.cloudflare_zone.this.account.id
}

# ビルドが CMS の Content API を Access の Service Auth で通るためのサービストークン。
resource "cloudflare_zero_trust_access_service_token" "blog_build" {
  account_id = local.cloudflare_account_id
  name       = "blog.lacolaco.net build (GitHub Actions)"
  duration   = "8760h"

  # time_rotating が置き換わる (= ローテーション期限を過ぎた) とトークンも作り直し、新しい期限を得る。
  # 新しいトークンと secret を先に用意し、古いトークンの削除を最後にして、置き換え中のビルドを止めない。
  lifecycle {
    replace_triggered_by  = [time_rotating.blog_build_token]
    create_before_destroy = true
  }
}

# ローテーション期限の 300 日を過ぎたあとの最初の plan/apply で置き換えが提案される。
# トークンの有効期限 (365 日) より 65 日早いので、その間に apply すればビルドは止まらない。
resource "time_rotating" "blog_build_token" {
  rotation_days = 300
}

# CMS の Access アプリケーションへ付ける再利用可能なポリシー。付け外しは README の手順で行う。
resource "cloudflare_zero_trust_access_policy" "blog_build" {
  account_id = local.cloudflare_account_id
  name       = "blog.lacolaco.net build service token"
  decision   = "non_identity"
  include = [
    { service_token = { token_id = cloudflare_zero_trust_access_service_token.blog_build.id } },
  ]
}

resource "github_actions_secret" "cms_access_client_id" {
  repository      = var.github_repository
  secret_name     = "CMS_ACCESS_CLIENT_ID"
  plaintext_value = cloudflare_zero_trust_access_service_token.blog_build.client_id
}

resource "github_actions_secret" "cms_access_client_secret" {
  repository      = var.github_repository
  secret_name     = "CMS_ACCESS_CLIENT_SECRET"
  plaintext_value = cloudflare_zero_trust_access_service_token.blog_build.client_secret
}

# apply を忘れてトークンが失効する前に、Cloudflare が期限の近いサービストークンをメールで知らせる。
resource "cloudflare_notification_policy" "expiring_service_token" {
  account_id = local.cloudflare_account_id
  name       = "Expiring Access service tokens"
  alert_type = "expiring_service_token_alert"
  enabled    = true
  mechanisms = {
    email = [{ id = var.notification_email }]
  }
}

output "access_policy_id" {
  description = "CMS の Access アプリケーションの policies に加えるポリシーの ID。"
  value       = cloudflare_zero_trust_access_policy.blog_build.id
}
