---
title: 'Angular Update Guide Skill for Agents'
slug: 'angular-update-guide-skill'
icon: ''
created_time: '2026-07-27T00:54:00.000Z'
last_edited_time: '2026-07-27T00:54:00.000Z'
tags:
  - 'Agent Skills'
published: true
locale: 'en'
canonical_url: 'https://zenn.dev/lacolaco/articles/angular-update-guide-skill'
channels:
  - 'Angular'
  - 'Code'
notion_url: 'https://app.notion.com/p/Angular-Update-Guide-Skill-for-Agents-3aa3521b014a8097855bebdb45df75fc'
features:
  katex: false
  mermaid: false
  tweet: false
auto_translated_from: '06560ea60f3aaf29fbd41c84082aa00556b790fd584e13afb4d924f98bd0b8bf'
---

The **Angular Update Guide** in the official Angular documentation is a handy tool for checking the scope of impact when upgrading Angular versions. However, because it is dynamic content on a website, it is difficult to supply as a data source when instructing an AI agent to perform an Angular update task, which poses the problem of requiring steps like WebFetch or browser-automation scraping.

https://angular.dev/update-guide

That said, the content of this update guide actually exists statically in the source code as TypeScript objects, so it becomes much easier to use if it is processed in advance and turned into an agent skill. So, what I created is `lacolaco/angular-skills`'s `angular-update-guide` skill.

https://github.com/lacolaco/angular-skills

```shell
# Install skills
npx skills add lacolaco/angular-skills

# Just one of the skills
npx skills add lacolaco/angular-skills -s angular-update-guide
```

As you can see by looking at the source code, its contents are just a single SKILL.md and a collection of XML files referenced by it, with no external tool calls whatsoever. The aim is to turn the guide content for each major version into XML files so that an AI agent can gather information by referencing them according to context.

If you find it troublesome to have an AI agent read the contents displayed in the Angular Update Guide, please feel free to give it a try. Also, something equivalent to this skill is ideally something I'd like to see included in the official Angular Skills, so I intend to work on proposing it there as well.