---
title: 'Summary of the Angular v22.2 Update'
slug: 'angular-v22-2-update'
icon: ''
created_time: '2026-10-03T02:39:00.000Z'
last_edited_time: '2026-10-18T15:17:00.000Z'
tags:
  - 'Angular CLI'
  - 'Angular Material'
  - 'Signals'
  - 'Angular Update'
published: true
locale: 'en'
canonical_url: 'https://zenn.dev/lacolaco/articles/angular-v22-2-update'
channels:
  - 'Angular'
  - 'Code'
notion_url: 'https://app.notion.com/p/Angular-v22-2-3de3521b014a80f5991afe2520dc8cd1'
features:
  katex: false
  mermaid: false
  tweet: false
auto_translated_from: '56878d28508c7991a739da378d0456de07d0589c32b43250ba21d2724d5492ec'
---

Angular v22.2.0 has been released. Since it's a monthly minor update, various features have been added. Let's take a look at what's in it. I've narrowed it down to the important changes, so if you want to know everything, check the official CHANGELOG.

## angular/angular

Here are the main changes in the framework:

https://github.com/angular/angular/blob/main/CHANGELOG.md#2220

### Allowing Access to Private Members from Templates

https://github.com/angular/angular/commit/48a0fd6e8a8d14bdc1d901ee5615f4b0ab698fe8

You can now reference private members of a class from a component's template HTML. I already wrote about the background and impact of this in another article, so feel free to read that one.

https://blog.lacolaco.net/posts/angular-private-fields

### Adding `strictUnclaimedEventNames`

https://github.com/angular/angular/commit/312e1d808902116fb8cd4e02d936260113453999

A compiler flag has been added that enforces that event bindings `(eventName)` in templates match either an event on the target DOM element or an output of a directive. This is currently opt-in and is not included in `strictTemplates`, so it needs to be configured individually.

```html
<!-- error -->
<button (unknownEvent)="...">
```

### Adding `@Component.deferredImports`

https://github.com/angular/angular/commit/7d9f55da11319da8f273d9edcd38ff2983bdbb0c

For components, directives, and pipes linked to a specific named `@defer` block via `@Component.deferredImports`, template type-checking now verifies that they are only used within that specified block. Using them outside `@defer` or inside a block with a different name results in a compile error.

```typescript
@Component({
  deferredImports: {
    blockA: [CmpA],
    blockB: [CmpB],
  },
  template: `
    @defer (name blockA) {
      <!-- error: CmpB (selector: 'cmp-b') is a dependency for blockB -->
      <cmp-b />
    }
  `,
})
export class App {}
```

### Adding ErrorBoundary Feature

https://github.com/angular/angular/commit/f6afb807c1e62d26b8b665f2b4a9a52c2433a673

https://github.com/angular/angular/commit/f4a5650ed9c71a8ee1dbd3003e13900464827757

https://github.com/angular/angular/pull/70463

A `@boundary` block has been added to catch rendering errors inside templates. When rendering within the block fails, it switches to the `@error` block, allowing you to handle errors in part of the screen within that scope. In `@error`, you can access the error via `$error`, and try re-rendering by clearing the error state with `$reset()`.

```html
@boundary {
  <complex-chart [data]="data" />
} @error {
  <p>チャートの描画に失敗した: {{ $error.message }}</p>
  <button (click)="$reset()">再試行</button>
}
```

The `onViewError` hook has also been added to `ErrorHandler`, allowing you to receive details about rendering errors. In addition, the Angular Language Service now supports `@boundary` and `@error`, enabling code completion, hover information, go to definition, block folding, and more for the new syntax.

https://blog.lacolaco.net/posts/angular-error-boundary

### Adding Testing Utilities for Directives

https://github.com/angular/angular/commit/05c4d5a8354228100b51176f295ed5dee4f3febc

`TestBed.createDirective` has been added, making it possible to test directives without defining a test host component yourself. From the returned `DirectiveFixture`, you can access the directive instance itself via `directiveInstance`, the host element via `nativeElement`, and run change detection with `detectChanges()`.

You can specify `inputBinding` or `outputBinding` in `bindings`. Because the tag name of the host element cannot be inferred for directives with only attribute selectors, you also specify `tagName`.

```typescript
import { Directive, input, inputBinding, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

@Directive({
  selector: '[active]',
  host: { '[class.active]': 'active()' },
})
class ActiveDirective {
  active = input(false);
}

it('入力に応じてホスト要素のクラスを切り替える', () => {
  const active = signal(true);
  const fixture = TestBed.createDirective(ActiveDirective, {
    tagName: 'div',
    bindings: [inputBinding('active', active)],
  });
  fixture.detectChanges();
  expect(fixture.nativeElement.classList.contains('active')).toBe(true);

  active.set(false);
  fixture.detectChanges();
  expect(fixture.nativeElement.classList.contains('active')).toBe(false);
});
```

### Retrieving `Injector` in View and Content Queries

https://github.com/angular/angular/commit/bd9b45b5cc1dd904cc4a5de45f6de8e1564b70b6

You can now specify `Injector` in the `read` option of view queries and content queries. What you get is the node injector of the element matched by the query, allowing you to resolve providers visible from that element's location.

```typescript
import { Component, Directive, InjectionToken, Injector, viewChild } from '@angular/core';

const TOKEN = new InjectionToken<string>('TOKEN');

@Directive({
  selector: '[localProvider]',
  providers: [{ provide: TOKEN, useValue: '要素内の値' }],
})
class LocalProviderDirective {}

@Component({
  imports: [LocalProviderDirective],
  template: '<div #target localProvider></div>',
})
class AppComponent {
  targetInjector = viewChild.required('target', { read: Injector });

  ngAfterViewInit() {
    console.log(this.targetInjector().get(TOKEN)); // 'Value inside the element'
  }
}
```

### Specifying Permanently Hidden Fields in Signal Forms

https://github.com/angular/angular/commit/d5e8b1ef7a02c84d4fd70a6b4d748ead9ff815bf

In Signal Forms' `hidden` rule, the condition can now be omitted. Previously, even if you wanted a field to always be hidden, you had to specify `{ when: () => true }`, but now you can just write `hidden(path)`. The target field will always have `hidden()` return `true`, and it will also be excluded from validation.

```typescript
import { Component, signal } from '@angular/core';
import { form, FormField, hidden } from '@angular/forms/signals';

@Component({
  imports: [FormField],
  template: `
    @if (!profileForm.publicUrl().hidden()) {
      <input [formField]="profileForm.publicUrl" />
    }
  `,
})
class ProfileComponent {
  profileModel = signal({ publicUrl: '' });
  profileForm = form(this.profileModel, (path) => {
    hidden(path.publicUrl);
  });
}
```

`hidden` is a rule that specifies the state of a field on the form data, not something that automatically hides the DOM. You toggle visibility on the template side by referencing `hidden()`, as shown in the example above.

### Exposing the `containsTree` API

https://github.com/angular/angular/commit/2720362818cdeb2a940171e4ab6f21cf78c6a302

`containsTree`, which was used internally by the router, is now a public API in `@angular/router`. You can pass two `UrlTree` instances to determine whether one is contained within the other. It can be used not just for comparisons against the current URL, but for comparing any arbitrary URLs with each other.

```typescript
import { containsTree, DefaultUrlSerializer } from '@angular/router';

const serializer = new DefaultUrlSerializer();
const container = serializer.parse('/products/42?category=books&page=2');
const target = serializer.parse('/products?category=books');

containsTree(container, target);                     // true
containsTree(container, target, { paths: 'exact' });  // false
containsTree(container, target, { queryParams: 'exact' }); // false
```

### Redirecting by Throwing `RedirectCommand`

https://github.com/angular/angular/commit/b65dea4f03e5fc01093a718c990c72ae9165c43f

You can now redirect by throwing a `RedirectCommand` from guards and resolvers. `RedirectCommand` now extends `Error`, and the router treats a thrown command as a redirect rather than a normal navigation error.

Previously, redirect instructions had to be returned as a return value, but now you can abort processing by throwing even from nested helper functions. You no longer need to return and propagate `RedirectCommand` all the way to the caller, and helper return types don't need to be mixed with redirect types.

```typescript
import { inject } from '@angular/core';
import { RedirectCommand, ResolveFn, Router } from '@angular/router';

function requireId(id: string | null): string {
  if (id === null) {
    throw new RedirectCommand(inject(Router).parseUrl('/not-found'));
  }
  return id;
}

export const idResolver: ResolveFn<string> = (route) => {
  return requireId(route.paramMap.get('id'));
};
```

### Exposing Router Resources API

https://github.com/angular/angular/commit/3064f3f1dccd78177bf3b86f8ea231102884f0d7

**Router Resources**, which handles route-level data fetching with the Resource API, is now a public API. You enable it with `withRouterResources()`, and define data fetching operations in a route's `resources`. It supports parallel loading across routes, non-blocking data fetching that doesn't block screen transitions, and re-fetching data without re-navigation.

https://blog.lacolaco.net/posts/angular-router-resources

### Stabilizing Automatic Per-Route Injector Cleanup

https://github.com/angular/angular/commit/7137a41223079b4b172aeccb5031347fcc947b79

The feature that automatically cleans up injectors for unused routes has been stabilized and is now available as `withAutoCleanupInjectors()`. The previous `withExperimentalAutoCleanupInjectors()` is now deprecated.

Normally, route injectors and the services provided in them are retained even when navigating to another screen. When this feature is enabled, after navigation completes, it checks routes in use and routes preserved for reuse, and destroys injectors that are no longer needed. Cleanup registered in services' `ngOnDestroy` and `DestroyRef` is also executed.

```typescript
import { ApplicationConfig } from '@angular/core';
import { provideRouter, withAutoCleanupInjectors } from '@angular/router';
import { routes } from './app.routes';

export const appConfig: ApplicationConfig = {
  providers: [provideRouter(routes, withAutoCleanupInjectors())],
};
```

### Encapsulation Support for Native CSS Nesting Syntax

https://github.com/angular/angular/commit/d0d7f57e0810a24ba16dbb1f2ab9f079a096fa3d

Native CSS nesting syntax is now handled correctly with `ViewEncapsulation.Emulated` style encapsulation. Scoping attributes for the component are now attached to nested child selectors as well, and `&` referencing the parent selector is supported.

```css
.card {
  .title {
    color: red;
  }

  &:hover {
    background: lightgray;
  }
}
```

### Binding Functions and Signals to `animate.enter` and `animate.leave`

https://github.com/angular/angular/commit/de5889ec4fab2b337e394eb994c8d428272d5ec9

A bug where animations wouldn't execute when directly passing a function or Signal that returns a class name to `[animate.enter]` and `[animate.leave]` has been fixed. Previously, you had to call it on the template side like `enterClass()`, but now the class name can be retrieved even when passing a reference like `enterClass`.

```typescript
import { Component, signal } from '@angular/core';

@Component({
  template: `
    <button (click)="show.set(!show())">切り替え</button>
    @if (show()) {
      <div [animate.enter]="enterClass" [animate.leave]="leaveClass">
        Hello
      </div>
    }
  `,
})
class Example {
  show = signal(true);
  enterClass = signal('fade-in');
  leaveClass = () => 'fade-out';
}
```

## angular/angular-cli

Here are the main changes in Angular CLI:

https://github.com/angular/angular-cli/blob/main/CHANGELOG.md#2220

### Specifying Root Directories for the MCP Server

https://github.com/angular/angular-cli/commit/41555dfb3b71d08cdfe2853bf2cbeca5b6942f67

A `--root` option has been added to `ng mcp`. At startup, you can explicitly specify the scope of file access allowed for the MCP server and the starting point for discovering Angular workspaces. Since `--root` can be specified multiple times, it can also be used when dealing with multiple workspaces or when starting the server from outside a workspace.

```bash
ng mcp --root /path/to/app-a --root /path/to/app-b
```

If the MCP client provides roots via `listRoots()`, those take precedence. If the client doesn't support it or returns an empty list, the `--root` specification is used; if neither is available, the current working directory is used.

### Narrowing Compilation Scope to Matched Tests

https://github.com/angular/angular-cli/commit/f47f77f5f6db5cda1493652f813c98c26f172ea9

In Vitest execution with `@angular/build:unit-test`, a bug was fixed where tests would fail due to type errors in test files not specified with `--include`. Previously, even when narrowing down the tests to run, all test files included in `tsconfig` were compiled.

```bash
ng test --include='src/app/services/test.service.spec.ts'
```

### Migrating File Watching to a Native Implementation

https://github.com/angular/angular-cli/commit/a6ef9cfbeace725d58c0f7f65640ef6de9b39c33

File watching in `@angular/build` has been replaced from `watchpack` to an implementation centered on `@parcel/watcher`. It uses OS file-watching APIs via C++ native bindings, reducing CPU and memory usage in watch mode. When polling is used or native watching is unavailable in the environment, it falls back to `chokidar`.

### Migrating the Sass Compiler to a Native Implementation

https://github.com/angular/angular-cli/commit/ecbcd87b8857225e4df3df7896b3236d63553f23

Sass compilation in `@angular/build` has transitioned from running the JavaScript version of Dart Sass in worker threads to using `sass-embedded`. It launches Dart's AOT-compiled binary as a separate process and requests compilation asynchronously via standard I/O. The compiler process is reused across multiple compilations.

The following improvements were reported in benchmarks:

- For Sass processing alone, median compilation time after compiler startup was about 1.3 to 4.3 times faster, with incremental compilation about 2 to 3 times faster.
- For overall `ng build` wall-clock time, it was reduced by about 8–14% for a small app with 5 Sass files. For a large app with 500 files, the initial build was about the same, while subsequent builds were about 2–3% faster.
- Peak memory usage of `ng build` was reduced by **about 14–29% in small apps and about 31–33% in large apps**.

In the benchmark examples, the effect of memory reduction was greater than time reduction for large apps.

### Precompiling Critical CSS Processing for SSR

https://github.com/angular/angular-cli/commit/23e3d44a7f051cd3bb67700b8d8407f73b7aa7f3

In `@angular/ssr`'s Critical CSS inlining, stylesheet analysis is now performed at build time. Critical CSS is the process of embedding the CSS needed for rendering directly into the HTML so that content can be displayed without waiting for external stylesheets to load. Previously, HTML and CSS were parsed during request processing, but the approach has changed to pre-generating a processing "plan" from CSS and including it in the server manifest. This reduces the burden of parsing CSS on every request, significantly cutting SSR CPU usage and response latency.

## angular/components

Here are the main changes in Angular CDK, Aria, Material, etc.:

https://github.com/angular/components/blob/main/CHANGELOG.md#2220

### Automatic Detection of Material Symbols

https://github.com/angular/components/commit/5d64e397b47e722e6ec8cd9eed69cd032766f656

`mat-icon` now automatically detects which Material Symbols font is loaded and applies the corresponding CSS class. Previously, the `material-icons` class for the older Material Icons was applied by default, but if only Material Symbols is loaded, the `material-symbols-*` class corresponding to Outlined, Rounded, or Sharp is used.

```html
<!-- Load the font in index.html -->
<link rel="stylesheet"
      href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined" />

<!-- No need to specify fontSet in the template -->
<mat-icon>home</mat-icon>
```

In the example above, the `material-symbols-outlined` class is automatically applied. This does not automatically load the font itself, so loading the font is still required separately. If both the older Material Icons and Material Symbols are loaded, the legacy `material-icons` takes precedence for backward compatibility.

### `disabledInteractive` Support in `MatMenuItem`

https://github.com/angular/components/commit/cacab5551ba8a4af365b0e99132ef21e87c3b3f5

The `disabledInteractive` input has been added to `MatMenuItem`. When used together with `disabled`, it accepts focus and hover while maintaining a disabled appearance. It can also be focused when navigating items with the keyboard, making it useful for things like explaining why an item cannot be operated via a tooltip.

```html
<button [matMenuTriggerFor]="menu">操作</button>

<mat-menu #menu="matMenu">
  <button mat-menu-item disabled [disabledInteractive]="true"
          matTooltip="この操作には管理者権限が必要">
    削除
  </button>
</mat-menu>
```

Unlike normal `disabled`, no native `disabled` attribute is added; it communicates the disabled state via `aria-disabled`.

### Angular Aria: Support for Omitting `value` on `MenuItem`

https://github.com/angular/components/commit/cd9c7da8b6caf503cf1c0b1de1e7e861077abefb

The `value` input can now be omitted on `MenuItem` in `@angular/aria/menu`. Previously, `value` was required even when handling clicks via each item's `(click)`, but now you don't need to provide dummy values for menu items that don't use them. Even if multiple items omit their value, no duplicate value warning is emitted.

```html
<div ngMenu>
  <button ngMenuItem (click)="newFile()">新規作成</button>
  <button ngMenuItem (click)="openFile()">開く</button>
</div>
```

### Signal Forms Support for `MatFormFieldControl`

https://github.com/angular/components/commit/42c72bf2ebb0a8ba0b38c5614814385b25df43e9

`MatFormFieldControl` can now handle custom controls that use Signal Forms. When you expose a form field via the `ngField` property, `mat-form-field` reads states like `valid` and `dirty` and reflects them in the corresponding CSS classes.

You can integrate with Signal Forms by adding `ngField` to the class provided as `MatFormFieldControl`.

```typescript
import { Component, forwardRef, inject } from '@angular/core';
import { FORM_FIELD, FormField } from '@angular/forms/signals';
import { MatFormFieldControl } from '@angular/material/form-field';

@Component({
  selector: 'app-custom-name-input',
  templateUrl: './custom-input.html',
  providers: [{
    provide: MatFormFieldControl,
    useExisting: forwardRef(() => CustomNameInput),
  }],
})
export class CustomNameInput {
  // Integration with Signal Forms
  readonly ngField: FormField<string> | null =
    inject(FORM_FIELD, {optional: true, self: true}) as FormField<string> | null;
}
```

Consumers of the form place the field inside `mat-form-field` by passing it with `[formField]` as usual. `inject(FORM_FIELD)` inside the control retrieves this Signal Forms directive.

```html
<mat-form-field>
  <mat-label>名前</mat-label>
  <app-custom-name-input [formField]="profileForm.name" />
</mat-form-field>
```

Previously, Angular Forms state was referenced via `ngControl`, but if `ngField` is present, it takes precedence and references the Signal Forms state.