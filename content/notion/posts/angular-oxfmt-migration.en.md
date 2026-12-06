---
title: 'Introducing Oxfmt to an Angular Project'
slug: 'angular-oxfmt-migration'
icon: ''
created_time: '2026-12-01T08:03:00.000Z'
last_edited_time: '2026-12-05T16:27:00.000Z'
tags:
  - 'Agent Skills'
  - 'Oxfmt'
  - 'Rust'
published: true
locale: 'en'
canonical_url: 'https://zenn.dev/lacolaco/articles/angular-oxfmt-migration'
channels:
  - 'Angular'
  - 'Code'
notion_url: 'https://app.notion.com/p/Angular-Oxfmt-4293521b014a80d0a10dda7bd978b680'
features:
  katex: false
  mermaid: false
  tweet: true
auto_translated_from: 'ab37bef6390b625ba877730cb56050cbcf8a35d44645e41032046b460ecdd44d'
---

In Oxfmt v0.81.0, released on December 1st, the formatter for Angular template HTML became a native Rust implementation. Previously, it was delegated to Prettier internally, so it didn't benefit from Oxfmt's signature speedups, but it has finally gained first-class support.

https://x.com/Cameron_C2/status/2127533763894841809?a=_iMFflGlJxDli_Xx54Y&s=20

## Sample Project

I prepared a sample where I actually introduced Oxfmt into a project created with the Angular CLI. In this project, starting from a state created with the `ng new` command where default Prettier is enabled, I introduced Tailwind CSS and migrated to Oxfmt with application code already in place.

https://github.com/lacolaco/angular-oxfmt-playground

Looking at the pull request for migrating to Oxfmt, you can see that it can be introduced with almost no formatting diff. As for the procedure, you just install the package, run the official migration command, and then tweak the configuration a bit.

https://github.com/lacolaco/angular-oxfmt-playground/pull/10

I don't think anyone would migrate by hand these days, so I also created a skill. From the `lacolaco/skills` repository, you can just install the `migrate-angular-oxfmt` skill, and you're all set. Copying and pasting the contents directly works too, I suppose. Feel free to use it however you like.

```shell
> npx skills add lacolaco/skills --skill migrate-angular-oxfmt
```

https://github.com/lacolaco/skills/blob/main/docs/angular/migrate-angular-oxfmt.md

## Does It Get Faster?

The sample project is very small in scale, so it's not really useful as a benchmark, but I took some measurements anyway. Looking at the median of 100 formatting runs, it looks significantly faster than Prettier without a cache. With caching, Prettier is naturally fast, but conversely, it's pretty impressive that Oxfmt without cache approaches the speed level of Prettier with cache. By the way, sorting Tailwind CSS classes seems to be heavy for both.

![image](/images/angular-oxfmt-migration/format-time.b52d1c8bd0b334c7.png)

I suspect the gap might widen even more in large-scale projects with hundreds or thousands of components, so if anyone can measure actual data in such cases, I'd love for you to share it on a blog, Zenn, or somewhere similar.