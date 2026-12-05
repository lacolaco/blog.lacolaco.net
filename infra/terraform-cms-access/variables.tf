# 入力は人が知っている名前にし、ID は main.tf で data source から引く。
# 値は秘密ではないため既定値で与える (*.tfvars は .gitignore で除外されるので使わない)。

variable "zone_name" {
  description = "CMS (cms.lacolaco.dev) を置く Cloudflare のゾーン名。アカウント ID はここから引く。"
  type        = string
  default     = "lacolaco.dev"
}

variable "github_repository" {
  description = "secret を登録する GitHub のリポジトリ名 (owner なし)。owner は providers.tf で指定する。"
  type        = string
  default     = "blog.lacolaco.net"
}

variable "notification_email" {
  description = "サービストークンの期限が近いことを知らせる宛先。公開リポジトリに置かないため既定値を持たず、apply 時に TF_VAR_notification_email で渡す。"
  type        = string
}
