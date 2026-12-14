![deploy](https://github.com/lacolaco/blog.lacolaco.net/workflows/deploy-production/badge.svg)
# blog.lacolaco.net

Astro blog. Posts, translations, tags and channels are published in the CMS (`https://cms.lacolaco.dev`). The `cms-sync` workflow writes them to `content/cms` and merges the change, and the build reads those files only. Do not edit `content/cms` by hand.

## Development

```
pnpm install
pnpm dev
```

`pnpm cms:sync` refreshes `content/cms` from the CMS Content API, which is behind Cloudflare Access.

- Local: connect WARP to the Zero Trust organization. No API token or password is needed. The WARP session for Access lasts 24 hours; when the CMS answers 302, run `warp-cli debug access-reauth` and sign in again.
- CI: `CMS_ACCESS_CLIENT_ID` and `CMS_ACCESS_CLIENT_SECRET` (an Access service token) are set only on the step of `cms-sync.yml` that runs `pnpm cms:sync`.

Without access the API answers 302 and `pnpm cms:sync` fails with a message saying so.

`pnpm sync` generates the `astro:content` types that `pnpm lint` needs. The CMS sends a `repository_dispatch` event of type `cms_publish`, which starts `cms-sync.yml`. A post dated in the future is synced but not built until its date; when that time passes, the CMS sends `cms_scheduled`, which starts `deploy-production.yml` to rebuild.
