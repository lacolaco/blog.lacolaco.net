---
title: 'Angular v22: Lazy-Loading Business Logic with injectAsync'
slug: 'angular-v22-injectasync'
icon: ''
created_time: '2026-06-21T23:49:00.000Z'
last_edited_time: '2026-07-12T00:37:00.000Z'
tags:
  - 'TypeScript'
  - 'Dependency Injection'
published: true
locale: 'en'
canonical_url: 'https://zenn.dev/lacolaco/articles/angular-v22-injectasync'
channels:
  - 'Angular'
  - 'Code'
notion_url: 'https://app.notion.com/p/Angular-v22-injectAsync-3813521b014a80c7aad1d3778117c09c'
features:
  katex: false
  mermaid: false
  tweet: false
auto_translated_from: '581af21de174aeac54468ebef5148052b099814724a052f11af84d485973818d'
---

The `injectAsync` function added in Angular v22 offers a new option for improving load times. In this post, I'll review the lazy-loading APIs that existed previously and introduce this new API.

https://angular.dev/guide/di/lazy-loading-services

## `injectAsync`

The `inject` function used for dependency injection creates a static reference to the target being injected. Because of this, if the dependent side is included in the initial load JS, the depended-upon side similarly increases the bundle size. In the following example, the `ReportView` component and the `ReportExporter` service are statically coupled, and their load timing cannot be separated.

```typescript
// Static import
import { ReportExporter } from './exporter';

@Component({...})
export class ReportView {
  // ReportView statically references ReportExporter
  exporter = inject(ReportExporter);
  
  export() {
    this.exporter.export();
  }
}
```

If `ReportExporter` isn't a feature that is always used, we might want to keep only `ReportView` in the initial load, deferring `ReportExporter` so that it is loaded for the first time when the export button is clicked. That's what `injectAsync` achieves. This function makes the injection of a specific service asynchronous, enabling bundle splitting and lazy-loading of modules.

As shown in the following example, you replace the static import reference to the `ReportExporter` service with a dynamic import in the argument to the `injectAsync` function. By doing this, the `this.exporter` field becomes a function that, when called, returns a reference to the service asynchronously. If you `await` the return value, you can use the service just like before.

```typescript
@Component({...})
export class ReportView {
  // Dynamic import
  // ReportView dynamically references ReportExporter
  exporter = injectAsync(() => import('./exporter').then(m => m.ReportExporter));
  
  async export() {
    const exporter = await this.exporter();
    exporter.export();
  }
}
```

### Usage Constraints

`injectAsync` can only be used with services declared with `@Injectable({ providedIn: 'root' })` or the `@Service()` decorator. Because of how it is dynamically integrated into the dependency injection system upon module loading, it does not support complex provider definitions.

## Lazy-Loading Methods and Use Cases

As in the example above, when a portion of the features provided by an application is infrequently used, it's worth considering lazy loading to avoid degrading the experience for users who don't use that feature. Angular provides several lazy-loading APIs, and choosing among them depends on the application domain—specifically, at what granularity and along what boundaries the application's features can be divided.

### Lazy Loading via Routes

The largest granularity of lazy loading is splitting bundles by the Router's page-loading units (routes). You can use `loadChildren` when you want to take advantage of parent-child route relationships to lazy-load pages under a certain path together, or `loadComponent` when you want to lazy-load a specific route.

```typescript
import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: 'login',
    // Lazy load the login page
    loadComponent: () => import('./components/auth/login-page'),
  },
  {
    path: 'admin',
    // Lazy load admin pages
    loadComponent: () => import('./admin/admin.component'),
    loadChildren: () => import('./admin/admin.routes'),
  },
];
```

In cases where accessible pages are cleanly separated by user permissions or similar criteria, introducing route-based lazy loading should prove effective.

https://angular.dev/best-practices/performance/lazy-loaded-routes

### Lazy Loading Partial Views

Using `@defer` blocks, you can make parts of a component view lazy-loadable. The view is loaded and initialized for the first time only when that area enters the viewport or when the user performs some action.

```typescript
@defer {
  <large-component />
} @placeholder {
  <p>プレースホルダーコンテンツ</p>
}
```

You can choose this when a particular component among a component's descendant views has a significant impact on bundle size, and its rendering speed isn't mission-critical. Examples might include a calendar widget or complex forms. A comment section on a blog post that isn't included in the above-the-fold view would also be an ideal candidate.

In cases where the frequency and timing of feature usage diverge depending on the screen area, lazy-loading views with `@defer` should work well.

https://angular.dev/best-practices/performance/defer

### Lazy Loading Services

When parts of the logic—rather than views—can be deferred, that's when you choose `injectAsync`, introduced in this article. If logic that relies on a large third-party library isn't needed for the initial load, and you can trigger loading when it becomes necessary, that's where `injectAsync` shines.

https://angular.dev/best-practices/performance/lazy-loading-services

### Lazy Loading Modules

Finally, an approach that's easy to forget because it isn't an Angular API: you can achieve module-level lazy loading simply by using ES Module dynamic imports (`import(...)`). That's because dynamic imports are converted into lazy loading during the Angular CLI build. If the targets being loaded are just functions, classes, constants, and so on, they have nothing to do with Angular's dependency injection or component system, so plain dynamic imports are all you need.

For a library used only in a specific use case, you can split by the service that uses it, or you can statically reference the service and split at the module level inside it. You can decide based on your implementation preferences. The only difference is whether the responsibility for asynchronous handling sits outside the service or inside it. Personally, I feel that if `injectAsync` can cover it, that's fine, but when complex DI provider definitions are needed, combining module-level lazy loading as appropriate might be the way to go.

## Summary

- `injectAsync` enables service-level bundle splitting and lazy loading by replacing DI references with dynamic imports.
- It is limited to services declared with `@Injectable({ providedIn: 'root' })` or `@Service()`, and does not support complex provider definitions.
- Lazy-loading methods and splitting units provided by Angular:
  - Routes: `loadChildren` / `loadComponent`
  - Partial views: `@defer`
  - Services: `injectAsync`
  - Other modules: `import(...)`