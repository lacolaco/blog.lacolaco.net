# 認証情報はファイルに置かず環境変数で渡す。
#   cloudflare: CLOUDFLARE_API_TOKEN (`cf auth login` の OAuth トークン。手順は README)
#   github:     GITHUB_TOKEN (例: `gh auth token`)
provider "cloudflare" {}

provider "github" {
  owner = "lacolaco"
}
