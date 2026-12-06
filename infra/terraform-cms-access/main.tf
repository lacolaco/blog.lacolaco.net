data "cloudflare_zone" "this" {
  filter = {
    name = var.zone_name
  }
}

locals {
  cloudflare_account_id = data.cloudflare_zone.this.account.id
}

resource "cloudflare_zero_trust_access_service_token" "blog_build" {
  account_id = local.cloudflare_account_id
  # 置き換えで新旧のトークンが同時に存在するため、名前を作成日で区別する。
  name     = "blog.lacolaco.net build ${formatdate("YYYY-MM-DD", time_rotating.blog_build_token.rfc3339)}"
  duration = "8760h"

  # 古いトークンの削除を新しい secret の登録の後にして、置き換え中のビルドを止めない。
  lifecycle {
    replace_triggered_by  = [time_rotating.blog_build_token]
    create_before_destroy = true
  }
}

# トークンの有効期限 (365 日) より前に置き換えを提案させる。
resource "time_rotating" "blog_build_token" {
  rotation_days = 300
}

resource "cloudflare_zero_trust_access_policy" "blog_build" {
  account_id = local.cloudflare_account_id
  name       = "blog.lacolaco.net build service token"
  decision   = "non_identity"
  include = [
    { service_token = { token_id = cloudflare_zero_trust_access_service_token.blog_build.id } },
  ]
}

# integrations/github 6.13.0 のスキーマでは plaintext_value が非推奨で、value がその後継である。
resource "github_actions_secret" "cms_access_client_id" {
  repository  = var.github_repository
  secret_name = "CMS_ACCESS_CLIENT_ID"
  value       = cloudflare_zero_trust_access_service_token.blog_build.client_id
}

resource "github_actions_secret" "cms_access_client_secret" {
  repository  = var.github_repository
  secret_name = "CMS_ACCESS_CLIENT_SECRET"
  value       = cloudflare_zero_trust_access_service_token.blog_build.client_secret
}

resource "cloudflare_notification_policy" "expiring_service_token" {
  account_id = local.cloudflare_account_id
  name       = "Expiring Access service tokens"
  alert_type = "expiring_service_token_alert"
  enabled    = true
  mechanisms = {
    email = [{ id = var.notification_email }]
  }
}

# ポリシーのアプリケーションへの付与はコード外のため、外れたら plan で警告する。
check "build_token_reaches_cms" {
  data "http" "content_properties" {
    url = "https://cms.lacolaco.dev/content/properties"
    request_headers = {
      "CF-Access-Client-Id"     = cloudflare_zero_trust_access_service_token.blog_build.client_id
      "CF-Access-Client-Secret" = cloudflare_zero_trust_access_service_token.blog_build.client_secret
    }
  }

  # 付与が外れると Access のログイン画面へリダイレクトされ、そこでも 200 が返るため、本文が CMS の JSON かで判定する。
  assert {
    condition     = data.http.content_properties.status_code == 200 && can(jsondecode(data.http.content_properties.response_body).tags)
    error_message = "サービストークンで CMS に到達できない。README の手順でポリシーをアプリケーションに付与する。"
  }
}

output "access_policy_id" {
  description = "CMS の Access アプリケーションの policies に加えるポリシーの ID。"
  value       = cloudflare_zero_trust_access_policy.blog_build.id
}
