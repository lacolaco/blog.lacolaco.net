![deploy](https://github.com/lacolaco/blog.lacolaco.net/workflows/deploy-production/badge.svg)
# blog.lacolaco.net

Astro blog. Posts, translations, tags and channels come from the CMS Content API (`https://cms.lacolaco.dev`) at build time; the repository holds no article files.

## Development

```
pnpm install
pnpm dev
```

The CMS is behind Cloudflare Access.

- Local: connect WARP to the Zero Trust organization. No API token or password is needed. The WARP session for Access lasts 24 hours; when the CMS answers 302, run `warp-cli debug access-reauth` and sign in again.
- CI: set `CMS_ACCESS_CLIENT_ID` and `CMS_ACCESS_CLIENT_SECRET` (an Access service token) only on the steps that run `astro build` or `astro sync`.

Without access the API answers 302 and the build fails with a message saying so.

`pnpm sync` generates the `astro:content` types that `pnpm lint` needs. Production builds also start on a `repository_dispatch` event of type `cms_publish`.
