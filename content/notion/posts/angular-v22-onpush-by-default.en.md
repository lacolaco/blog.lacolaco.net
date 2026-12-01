---
title: 'Angular v22: Introduction of ChangeDetectionStrategy.Eager and OnPush by
  Default'
slug: 'angular-v22-onpush-by-default'
icon: ''
created_time: '2026-04-22T14:43:00.000Z'
last_edited_time: '2026-04-30T03:24:00.000Z'
tags:
  - 'Signals'
  - 'Angular CLI'
published: true
locale: 'en'
canonical_url: 'https://zenn.dev/lacolaco/articles/angular-v22-onpush-by-default'
channels:
  - 'Angular'
  - 'Code'
notion_url: 'https://app.notion.com/p/Angular-v22-ChangeDetectionStrategy-Eager-OnPush-By-Default-34a3521b014a808f9211c3a1b715c44d'
features:
  katex: false
  mermaid: false
  tweet: false
auto_translated_from: '30013667eb57c20219f409fcc31cf09c306107105e9977433c92a93c4f3de341'
---

In Angular v21.2, `ChangeDetectionStrategy.Eager` was newly added as an option for a component's change detection strategy. That said, its behavior is completely identical to the existing `ChangeDetectionStrategy.Default`; it is merely an added alias.

https://github.com/angular/angular/pull/66830

As of v21, you can choose between `Eager` (= `Default`) and `OnPush` for the change detection strategy, but **in v22,** `OnPush` **will finally become the default**. The migration path for existing projects is also taking shape, so I will explain it here.

## Default-to-Eager Migration

https://github.com/angular/angular/commit/cb4cb77053a817fe800af6395783720761e29ada

Through the `ng update` migration to Angular v22, components with no strategy specified or with `Default` specified will be automatically rewritten to `Eager`. Because of this, existing projects will continue to run with the same change detection behavior as before, so no breaking changes will occur.

## OnPush By Default

https://github.com/angular/angular-cli/commit/6572a69443356ff0022e6ce162915125fee0e3bb

https://github.com/angular/angular/commit/eae8f7e30b9f8bebdcdb535bd86260199c34274b

Starting in v22, the change detection strategy for components generated via `ng new` or `ng generate` will default to `OnPush`. Of course, if you explicitly set the component generation option to `changeDetection: Eager` in your configuration file, that will be applied; otherwise, new code will run in OnPush mode out of the box.

## Eager-to-OnPush Migration?

For now, there is no discussion about deprecating `Eager` mode. While `OnPush` has performance advantages, there is probably no need to rush into migrating existing code. When moving forward with migration, things tend to go more smoothly if you first migrate internal component state to signals. The primary reason a component stops working when switched to `OnPush` is when class fields are mutated internally; however, if the fields are `Signal`s, the template will automatically subscribe to changes in those `Signal`s.

```diff
@Component({
  template: `
-   <div>{{ userData?.name }}</div>
+   <div>{{ userData()?.name }}</div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Component {
   private userService = inject(UserService);

-  userData?: UserData | undefined;
+  readonly userData = signal<UserData | undefined>(undefined);

loadUserData() {
    this.userService.getUserData().then((data) => {
-      this.userData = data;
+      this.userData.set(data);
    });
  }
}
```

In the first place, the reason the Angular team wants to push `OnPush` more than ever is to encourage existing projects to go Zoneless. Moving to `OnPush` is recommended in order to peel away the dependency on Zone.js. While not strictly required, if an application runs entirely on `OnPush`, you can be certain that Zone.js is not needed. Conversely, as long as there are components running in `Eager` mode, you cannot rule out a potential dependency on Zone.js.

The Angular MCP Server also provides a tool called `onpush_zoneless_migration` to assist AI agents with `OnPush` migration and going Zoneless.

https://angular.dev/guide/zoneless

https://angular.dev/ai/mcp

Even though existing code will continue to work as-is, the Angular ecosystem moving forward will likely develop under the assumption that "of course `OnPush` is the default." If you want to reap all of those benefits, migrating to `OnPush` and going Zoneless is probably an unavoidable path.

## Summary

- In Angular v22, `ChangeDetectionStrategy.Eager` is treated as the successor to `Default`
- For existing code, components with `Default` or no strategy specified are automatically migrated to `Eager` via `ng update`, preserving their behavior
- Newly created components will default to `OnPush`
- There is no immediate need to migrate existing `Eager` components, but the ecosystem will likely evolve with `OnPush` as the premise going forward