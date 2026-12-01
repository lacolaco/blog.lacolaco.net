---
title: 'Angular: Error Boundaries Explained'
slug: 'angular-error-boundary'
icon: ''
created_time: '2026-10-18T15:05:00.000Z'
last_edited_time: '2026-10-18T23:44:00.000Z'
tags: []
published: true
locale: 'en'
canonical_url: 'https://zenn.dev/lacolaco/articles/angular-error-boundary'
channels:
  - 'Angular'
  - 'Code'
notion_url: 'https://app.notion.com/p/Angular-Error-Boundary-3fd3521b014a809d9a07c4a1270cadaa'
features:
  katex: false
  mermaid: false
  tweet: false
auto_translated_from: '6f2aeb1a23d357684a18e9b8d7818513915f08928dbec878b44433286090d025'
---

Angular v22.2 introduced the **Error Boundary** feature in developer preview. In this article, I'll explain its basic usage through concrete use cases.

https://blog.lacolaco.net/posts/angular-v22-2-update

## What Is an Error Boundary?

An **error boundary** is a boundary that catches errors occurring within a certain scope and decides whether to propagate them outward or handle them on the spot. The most familiar example is probably the standard `try/catch` exception-handling syntax. Because declarative UI components are rendered at timings managed by the library, user code cannot catch exceptions that occur during rendering or updates. This makes it necessary to have a mechanism to **designate parts of the component tree as error boundaries**.

An error boundary in a UI is a mechanism to replace a part of the screen with a **fallback UI** when rendering fails inside the boundary, keeping the rest of the screen usable. In React, for example, error boundaries are commonly used to isolate parts of the component tree from broken UIs and replace them with fallback UIs. In the following example, if an exception occurs while rendering `Chart`, only the content inside the boundary is replaced with an error message, while `Navigation` outside the boundary remains intact.

```javascript
import { ErrorBoundary } from 'react-error-boundary';

function App() {
  return (
    <main>
      <Navigation />
      <ErrorBoundary fallback={<p>グラフを表示できませんでした。</p>}>
        <Chart />
      </ErrorBoundary>
    </main>
  );
}
```

Because Angular previously lacked the ability to create error boundaries within parts of the component tree like this, you had no choice but to handle all errors using the global `ErrorHandler` API. This problem is solved by the **built-in error boundaries** introduced in Angular v22.2.

https://angular.dev/guide/templates/error-boundaries

## Use Cases

### Displaying Fallbacks for Rendering Errors

As a first example, let's take a dashboard-like view where several widgets are arranged. Wrapping each widget in `@boundary` results in a template like this. When an exception occurs during initialization or change detection inside `@boundary`, the contents of `@error` are displayed instead of that widget.

```typescript
// fallback/fallback.ts
import { Component } from '@angular/core';
import { Chart } from '../chart';
import { Navigation } from '../navigation';
import { KpiSummary } from './kpi-summary';
import { RecentOrders } from './recent-orders';

@Component({
  selector: 'app-fallback',
  imports: [Chart, KpiSummary, Navigation, RecentOrders],
  template: `
    <main>
      <app-navigation />
      @boundary {
        <app-chart />
      } @error {
        <p>The sales chart could not be displayed.</p>
      }
      @boundary {
        <app-kpi-summary />
      } @error {
        <p>The KPIs could not be displayed.</p>
      }
      @boundary {
        <app-recent-orders />
      } @error {
        <p>The recent orders could not be displayed.</p>
      }
    </main>
  `,
})
export class Fallback {}
```

Even if the Sales Chart widget's API returns malformed data, only the Sales Chart displays an error, while KPIs and Recent Orders remain usable. Without an error boundary, the entire application would crash, leaving a blank white screen. User experience can be improved by **isolating error-prone components** that depend on dynamic data.

<figure>
  <img src="/images/angular-error-boundary/fallback-valid-v2.4b64a167f33f1e83.png" alt="すべてのウィジェットが描画されている状態">
  <figcaption>すべてのウィジェットが描画されている状態</figcaption>
</figure>

<figure>
  <img src="/images/angular-error-boundary/fallback-broken-v2.28c08d30c1631990.png" alt="売上チャートだけがフォールバックUIに置き換わった状態">
  <figcaption>売上チャートだけがフォールバックUIに置き換わった状態</figcaption>
</figure>

#### Swallowing Rendering Errors to Skip Display

There are cases where you don't even need to show a fallback UI—if it can't render, simply not displaying it is fine. A campaign banner rendered based on dynamically delivered configurations is one such example. Even if the config is broken and the banner fails to render, users aren't inconvenienced as long as the banner simply doesn't appear. In cases like this, leaving the `@error` block empty allows you to swallow the error and skip rendering altogether.

```typescript
// hide-on-error/hide-on-error.ts
import { Component } from '@angular/core';
import { KpiSummary } from '../fallback/kpi-summary';
import { Navigation } from '../navigation';
import { CampaignBanner } from './campaign-banner';

@Component({
  selector: 'app-hide-on-error',
  imports: [CampaignBanner, KpiSummary, Navigation],
  template: `
    <main>
      <app-navigation />
      @boundary {
        <app-campaign-banner />
      } @error {}
      <app-kpi-summary />
    </main>
  `,
})
export class HideOnError {}
```

Note that even when you want to skip display, **an empty** `@error` **block cannot be omitted**. It will compile without an `@error` block, but in that case, because there is no `@error` block to render when an exception occurs, the error will be thrown outside the boundary.

<figure>
  <img src="/images/angular-error-boundary/hide-on-error-valid-v2.5422276b2f2ab87d.png" alt="バナーが表示されている状態">
  <figcaption>バナーが表示されている状態</figcaption>
</figure>

<figure>
  <img src="/images/angular-error-boundary/hide-on-error-broken-v2.ffca8c18a29acbed.png" alt="設定が壊れてバナーが表示されなくなった状態">
  <figcaption>設定が壊れてバナーが表示されなくなった状態</figcaption>
</figure>

### Retrying Rendering

Calling `$reset()`, which is available inside `@error`, clears the error state and retries rendering. However, if the underlying situation hasn't changed, the same exception will just occur again and return to the `@error` display, so you need to eliminate the cause of the error before calling it.

In the following example, consider a case where a user's saved chart display settings are corrupted, causing the chart to fail to render. We place a button inside the error display to reset the settings to their defaults, and after restoring them, call `$reset()` to redraw the chart.

```typescript
// retry/retry.ts
import { Component, inject } from '@angular/core';
import { Navigation } from '../navigation';
import { ChartSettingsService } from './chart-settings.service';
import { SeriesChart } from './series-chart';

@Component({
  selector: 'app-retry',
  imports: [Navigation, SeriesChart],
  template: `
    <main>
      <app-navigation />
      @boundary {
        <app-series-chart />
      } @error {
        <p>The chart settings are invalid.</p>
        <button type="button" (click)="restoreDefaults($reset)">Restore default settings</button>
      }
    </main>
  `,
})
export class Retry {
  private readonly chartSettings = inject(ChartSettingsService);

  restoreDefaults(reset: () => void): void {
    this.chartSettings.restoreDefaults();
    reset();
  }
}
```

Inside the `@error` block, `$reset` can be referenced as a function, so you can pass it as an argument to a component method like this. In template type checking, `$reset` is treated as type `() => void`, allowing you to type the method's parameter accordingly.

<figure>
  <img src="/images/angular-error-boundary/retry-valid-v2.47fc942869a1ad58.png" alt="チャートが描画されている状態">
  <figcaption>チャートが描画されている状態</figcaption>
</figure>

<figure>
  <img src="/images/angular-error-boundary/retry-broken-v2.2777146d820e9a21.png" alt="初期値に戻すボタンが表示された状態">
  <figcaption>初期値に戻すボタンが表示された状態</figcaption>
</figure>

### Changing the Display Based on the Error

For example, consider a component that displays account information for a logged-in user. If the user logs out in another tab, their session ends, and the user information referenced while the component is rendering is lost. Unlike a simple render failure, in this case we want to show a link to log back in.

```typescript
// auth.ts (excerpt)
export class UnauthenticatedError extends Error {}

// inside AuthService
requireUser(): User {
  const user = this.user();
  if (user === null) {
    throw new UnauthenticatedError('No user is signed in.');
  }
  return user;
}
```

In the template, you can inspect the error using the `when` condition on `@error`. You prepare a predicate function on the component like this:

```typescript
// error-types/error-types.ts (inside the component class)
readonly isUnauthenticated = (error: unknown) => error instanceof UnauthenticatedError;
```

Then, by declaring branching conditions for errors in the template, you can fall back to different UIs for each `when` condition. For exceptions other than `UnauthenticatedError`—such as a `TypeError` occurring during rendering because user information is corrupted—the unconditional `@error` block is displayed.

```typescript
// error-types/error-types.ts
import { Component } from '@angular/core';
import { UnauthenticatedError } from '../auth';
import { Navigation } from '../navigation';
import { AccountSummary } from './account-summary';

@Component({
  selector: 'app-error-types',
  imports: [AccountSummary, Navigation],
  template: `
    <main>
      <app-navigation />
      @boundary {
        <app-account-summary />
      } @error (let error; when isUnauthenticated(error)) {
        <p>Your session has ended.</p>
        <a href="/sign-in">Sign in again</a>
      } @error {
        <p>Your account could not be displayed.</p>
      }
    </main>
  `,
})
export class ErrorTypes {
  readonly isUnauthenticated = (error: unknown) => error instanceof UnauthenticatedError;
}
```

<figure>
  <img src="/images/angular-error-boundary/error-types-signed-in.30df8f3d728b76bd.png" alt="ログイン中のユーザーが表示されている状態">
  <figcaption>ログイン中のユーザーが表示されている状態</figcaption>
</figure>

<figure>
  <img src="/images/angular-error-boundary/error-types-signed-out.80dd2c50d65e0a0d.png" alt="セッションが終了した状態">
  <figcaption>セッションが終了した状態</figcaption>
</figure>

### Collecting Rendering Errors with onViewError

While error boundaries make it possible to prevent application crashes, simply swallowing errors can cause issues in some cases. A high error frequency might indicate that something is wrong with a backend API. In situations like that, you may want to record occurrences of fallbacks in an error collection service. Using the `onViewError` method on `ErrorHandler`, you can **receive and process errors caught by error boundaries**. The following example assumes using Sentry as the error collection service.

```typescript
// on-view-error/app-error-handler.ts
import { ErrorHandler, Injectable, reflectComponentType, Type } from '@angular/core';
import type { ErrorDetails } from '@angular/core';
import { Sentry } from './sentry';

@Injectable()
export class AppErrorHandler implements ErrorHandler {
  handleError(error: unknown): void {
    Sentry.captureException(error);
  }

  onViewError(error: Error, details: ErrorDetails): void {
    Sentry.captureException(error, {
      tags: {
        component: selectorOf(details.declarationType),
        boundary: details.boundary ? selectorOf(details.boundary.type) : 'none',
      },
    });
  }
}

// Class names are minified in production builds, so the selector names the component instead.
function selectorOf(type: Type<unknown>): string {
  return reflectComponentType(type)?.selector ?? type.name;
}
```

The `ErrorDetails` object includes the class (`declarationType`) and instance (`declarationInstance`) of the component or directive where the error occurred, as well as the class of the component declaring the boundary that caught the error (`boundary.type`). In this example, these are sent as Sentry tags so that you can aggregate which component's rendering failed on which screen. However, because class names are minified in production builds and original names cannot be retrieved from the `name` property, `reflectComponentType` is used to extract the component selector for the tag value.

https://angular.dev/api/core/ErrorDetails

## Summary

With the introduction of built-in error boundaries as template syntax, implementing resilient applications that don't easily crash has become considerably easier. In contexts where Angular is often used—such as complex enterprise administration panels with many features—it would be a good idea to use error boundaries like firewalls so that an error in one part doesn't break the entire application.

In particular, in contexts like [A2UI](https://a2ui.org/) or Generative UI where UIs are displayed using LLM-generated JSON as input, we inevitably have to handle fundamentally non-deterministic and untrusted data on the client side. Defending with validation is important, but leveraging error boundaries so that the application doesn't crash even in the worst-case scenario will likely become a standard practice going forward.

Personally, this is a feature I've wanted for a long time, so I'm very glad it's finally available starting in v22.2. While keeping in mind that it's in developer preview, let's make active use of it.

The sample code for this article is available on GitHub.

https://github.com/lacolaco/angular-error-boundary-example