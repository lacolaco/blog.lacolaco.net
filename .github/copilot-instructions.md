# GitHub Copilot Instructions for blog.lacolaco.net

## Project Overview
- Personal blog built with Astro 4.x, React 18.x, and Tailwind CSS 3.x
- Posts, translations, tags and channels are published in the CMS (`https://cms.lacolaco.dev`) and copied to `content/cms` by the `cms-sync` workflow; the build reads those files
- Supports Japanese (default) and English locales via Astro i18n
- TypeScript with Zod for schema validation, pnpm package manager

## Key Boundaries
- `content/cms` is a copy of the CMS and the repository holds no images; fix post body, frontmatter and image problems in the CMS
- Application code is editable (components, utilities, styles)
- Only suggest Astro components (.astro) when no client interactivity needed
- React components (.tsx) should be used only when client-side interactivity is required

## Code Guidelines
- Use TypeScript for all files
- Prefer Astro components over React when possible
- Use Tailwind for styling (check existing patterns in similar components)
- Use Zod for validation with exported inferred types
- Use English for all comments and documentation
- Keep code comments minimal - prioritize self-documenting code
- Always verify code after modification
- Handle errors with typed error responses, avoid generic catch blocks

## Structure & Extensions
- `src/`
  - `components/*.astro|*.tsx` - UI components
  - `layouts/*.astro` - Page layouts
  - `pages/*.astro|*.ts` - Routes and endpoints
  - `libs/*.ts` - Shared utilities
- `src/libs/cms/` - CMS client and the Astro content loader (`src/content.config.ts` registers `posts` (ja) and `postsEn` (en); entry id is the CMS `article_id`)
- `src/libs/post/properties.ts` - tag and channel definitions from `GET /content/properties`
- `tools/rehype-image-cdn/` - adds `/cdn-cgi/image/` srcset to images served from `media.lacolaco.net`
- English versions are translations stored in the CMS; there is no translation pipeline in this repository

## i18n Implementation
- Files follow `src/pages/[locale]/path.astro` pattern
- Use `getRelativeLocaleUrl()` for links between pages
- Reference existing i18n implementations in similar components

## Naming Conventions
- React components: PascalCase (.tsx)
- Astro components: PascalCase (.astro)
- Utilities: camelCase (.ts)
- Type/schema definitions: PascalCase with Type/Schema suffix

## Commands & Verification
- Development: `pnpm run dev`
- `pnpm cms:sync` refreshes `content/cms` from the CMS; locally WARP must be connected to the Zero Trust organization, CI uses `CMS_ACCESS_CLIENT_ID`/`CMS_ACCESS_CLIENT_SECRET`
- Always test changes with appropriate command

## Git Commit
- Format: `<type>[scope]: <description>`
- Types: feat, fix, docs, style, refactor, perf, test, chore
- Present tense, imperative mood

## Communication
- Use technical language appropriate for Astro developers
- Keep responses concise and practical
- Communicate in user's preferred language (Japanese or English)
