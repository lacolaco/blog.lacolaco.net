---
title: 'Angular: Implementing summaryResource to Turn Built-in AI into Signals'
slug: 'angular-builtin-summarizer-resource'
icon: ''
created_time: '2026-04-27T07:49:00.000Z'
last_edited_time: '2026-04-30T03:24:00.000Z'
tags:
  - 'Signals'
  - 'Dependency Injection'
  - 'Chrome'
  - 'AI'
published: true
locale: 'en'
canonical_url: 'https://zenn.dev/lacolaco/articles/angular-builtin-summarizer-resource'
channels:
  - 'Angular'
  - 'Code'
notion_url: 'https://app.notion.com/p/Angular-Built-in-AI-Signal-summaryResource-34f3521b014a80149b66c11891b89391'
features:
  katex: false
  mermaid: false
  tweet: false
auto_translated_from: 'd8357594acc038bafff98dfa01f3f4daee6820cd1b9c1923f7c043f34513e30a'
---

I previously wrote a post about enabling blog post summaries using the Summarizer API, which is part of Chrome's built-in AI features.

https://developer.chrome.com/docs/ai/summarizer-api?hl=ja

https://blog.lacolaco.net/posts/implement-article-summary-feature

This time, I tried wrapping the asynchronous processing with Angular's Resource API to use the Summarizer API within an Angular application. Let's see how we can call the Summarizer API reactively in sync with application state managed by Signals.

You can check out a working sample on StackBlitz. Note that since only Chrome supports the Summarizer API, it won't work in other browsers.

https://stackblitz.com/github/lacolaco/angular-built-in-ai?ctl=1&embed=1&file=src%2Fapp%2Fapp.ts

## Prototype: `summaryResource`

First, let me introduce the final interface of `summaryResource`. In the following `App` component, the `summaryResource` function is called with the `input` string signal bound to a textarea as its argument. The returned `SummaryResource` exposes the Summarizer API's state via the `summary.summarizerAvailability()` status signal, and the summarized result of the `input` content via the `summary.value()` string signal.

```typescript
import { Component, signal } from '@angular/core';
import { debounce, form, FormField } from '@angular/forms/signals';
import { summaryResource } from './summarized.resource';

@Component({
  selector: 'app-root',
  imports: [FormField],
  template: `
    <div>
      <h1>Built-in AI Summarizer</h1>

      <div>
        <div>
          <label for="input-text">入力テキスト</label>
        </div>
        <textarea
          id="input-text"
          [formField]="inputForm"
          placeholder="要約したい長文をここに貼り付け"
        ></textarea>
      </div>

      <section>
        @switch (summary.summarizerAvailability()) {
          @case ('unavailable') {
            <p>要約機能は利用できません。</p>
          }
          @case ('downloadable') {
            <button type="button" (click)="summary.initialize()">
              要約機能を初期化
            </button>
          }
          @case ('downloading') {
            <p>要約機能をダウンロード中…</p>
          }
          @case ('available') {
            @switch (summary.status()) {
              @case ('idle') {
                <p>テキストを入力すると要約が表示されます。</p>
              }
              @case ('loading') {
                <p>要約しています…</p>
              }
              @case ('error') {
                <p>{{ summary.error()?.message }}</p>
              }
              @case ('resolved') {
                <p>{{ summary.value() }}</p>
              }
            }
          }
        }
      </section>
    </div>
  `,
})
export class App {
  protected readonly input = signal('');
  readonly inputForm = form(this.input, (control) => {
    debounce(control, 500);
  });

  protected readonly summary = summaryResource(this.input, {
    summarizerOptions: {
      outputLanguage: 'ja',
    },
  });
}
```

Much like the mental model of Angular's built-in `httpResource`, it hides internal asynchronous processing and represents the result of async operations on dynamic values as a Resource type.

From here, I'll walk through how this `summaryResource` was built.

## Summarizer API

I covered this briefly in the previous article, and for the latest information you should check the official docs, so I won't go too deep into the details of the Summarizer API itself here. First, we create a function to call the Summarizer API directly from the application. In the following code, I wrote a function that detects whether the `Summarizer` variable even exists in the runtime environment and wraps calls to `Summarizer.availability` and `Summarizer.create`. This keeps the rest of the application free from knowing the details of how to call the Summarizer API.

```typescript
// ai/summarizer.ts
export const isSummarizationSupported = 'Summarizer' in self;

export async function getBuiltinAISummarizerAvailability(
  options?: SummarizerCreateCoreOptions,
): Promise<Availability> {
  if (!isSummarizationSupported) return 'unavailable';
  return Summarizer.availability(options);
}

export async function createBuiltinAISummarizer(
  options: SummarizerCreateOptions = {},
): Promise<Summarizer> {
  const availability = await getBuiltinAISummarizerAvailability(options);
  if (availability === 'unavailable') {
    throw new Error('Summarizer API is unavailable on this device.');
  }
  return Summarizer.create(options);
}
```

## SummarizerFactory

While this isn't the core focus of this post, handling environment differences is necessary when using built-in AI features in practice. I set it up via DI so that it swaps in a Noop implementation that doesn't summarize anything in environments where the Summarizer API isn't available. Of course, it also serves as a hook point for swapping in an arbitrary Summarizer implementation during testing.

```typescript
// summarizer-factory.ts
import { Injectable } from '@angular/core';
import {
  createBuiltinAISummarizer,
  getBuiltinAISummarizerAvailability,
  isSummarizationSupported,
} from './ai/summarizer';

@Injectable({
  providedIn: 'root',
  useFactory: () =>
    isSummarizationSupported ? new BuiltinAISummarizerFactory() : new NoopSummarizerFactory(),
})
export abstract class SummarizerFactory {
  abstract availability(options?: SummarizerCreateCoreOptions): Promise<Availability>;
  abstract create(options?: SummarizerCreateOptions): Promise<Summarizer>;
}

@Injectable()
export class BuiltinAISummarizerFactory extends SummarizerFactory {
  override availability(options?: SummarizerCreateCoreOptions): Promise<Availability> {
    return getBuiltinAISummarizerAvailability(options);
  }

  override create(options?: SummarizerCreateOptions): Promise<Summarizer> {
    return createBuiltinAISummarizer(options);
  }
}

@Injectable()
export class NoopSummarizerFactory extends SummarizerFactory {
  override async availability(): Promise<Availability> {
    return 'available';
  }

  override async create(): Promise<Summarizer> {
    // Minimal stub for environments without Built-in AI API support / tests.
    return {
      summarize: async (input: string) => input,
      summarizeStreaming: () => new ReadableStream<string>(),
      destroy: () => {},
    } as unknown as Summarizer;
  }
}
```

## SummaryResource

This is the core of the `summaryResource` function. It's a bit complex, so let's look at the pieces one by one.

First, the `SummaryResource` type returned by the function. It adds two fields to the `Resource<T>` type provided by Angular. As the name suggests, `summarizerAvailability` is a signal representing the availability status of the Summarizer instance itself. The other, `initialize`, is a function to explicitly trigger the creation of the `Summarizer` instance.

```typescript
/**
 * Resource returned by {@link summaryResource}.
 * Standard `Resource<string>` with Summarizer-specific properties added.
 */
export interface SummaryResource extends Resource<string> {
  /** Availability of the Summarizer. Reflects the return value of `Summarizer.availability()`. */
  readonly summarizerAvailability: Signal<Availability>;

  /**
   * Creates the Summarizer and starts summarization. Idempotent.
   * When `summarizerAvailability()` is `'downloadable'`, it must be called from a user interaction (such as a click).
   */
  initialize(): void;
}
```

The reason `initialize` is needed is that the AI model used internally by the Summarizer API is downloaded on demand when required, but the specification requires a user action to initiate that download. In other words, it cannot be started by events like page load; it must be triggered by a user interaction event, such as a button click.

[https://developer.chrome.com/docs/ai/get-started#user-activation](https://developer.chrome.com/docs/ai/get-started#user-activation)

> If the device can support built-in AI APIs, but the model is not yet downloaded, the user must meaningfully interact with your page for your application to start a session with `create()`.

Therefore, in `summaryResource`, we branch conditionally so that `initialize` is called automatically only when the result of calling `factory.availability` is `available` or `downloading`, as shown below.

```typescript
export const summaryResource = (
  source: () => string,
  options: {
    summarizerOptions?: SummarizerCreateOptions;
    injector?: Injector;
  } = {},
): SummaryResource => {
  const injector = options.injector ?? inject(Injector);
  const factory = injector.get(SummarizerFactory);
  const summarizerOptions = options.summarizerOptions;

  const state = signal<ResourceSnapshot<string>>({ status: 'idle', value: '' });
  const summarizerAvailability = signal<Availability>('unavailable');

  let initialized = false;

  const initialize = async () => {
    if (initialized) {
      return;
    }
    initialized = true;
    // ...
  }

  factory.availability(summarizerOptions).then((availability) => {
    if (availability === 'unavailable') {
      initialized = true;
      state.set({ status: 'idle', value: '' });
      return;
    }
    if (availability === 'available' || availability === 'downloading') {
      initialize();
    }
  });

  return {
    ...resourceFromSnapshots(state),
    summarizerAvailability,
    initialize,
  };
};
```

Next, creating the `Summarizer` instance. As shown below, the `initialize` function calls `factory.create` to create a Summarizer instance. The Promise from this `factory.create` call waits for the model download. In other words, by the time the Promise resolves, `summarizerAvailability` is `available`.

In addition, tied to the Resource's destruction, `DestroyRef` is used to destroy the `Summarizer` instance. This prevents unintended memory leaks.

```typescript
export const summaryResource = (
  source: () => string,
  options: {
    summarizerOptions?: SummarizerCreateOptions;
    injector?: Injector;
  } = {},
): SummaryResource => {
  const injector = options.injector ?? inject(Injector);
  const destroyRef = injector.get(DestroyRef);
  const factory = injector.get(SummarizerFactory);
  const summarizerOptions = options.summarizerOptions;

  const state = signal<ResourceSnapshot<string>>({ status: 'idle', value: '' });
  const summarizerAvailability = signal<Availability>('unavailable');

  let initialized = false;
  let activeSummarization: Promise<string> | null = null;

  const initialize = async () => {
    if (initialized) {
      return;
    }
    initialized = true;

    const summarizer = await factory.create(summarizerOptions);
    summarizerAvailability.set('available');
    destroyRef.onDestroy(() => {
      summarizer.destroy();
    });
  };

  return {
    ...resourceFromSnapshots(state),
    summarizerAvailability,
    initialize,
  };
};
```

Finally, the implementation of reactively summarizing the input text. In the following code, an `effect` is declared inside the `initialize` function. This `effect` subscribes to the `source` signal, and when `source` is updated, this function runs again. If the input text isn't empty, it calls `summarizer.summarize` to generate a summary. Because this summarization process takes time, the input text might be updated while summarization is still in progress. A key point here is managing state via the `activeSummarization` variable and implementing cancellation handling via `AbortController` and the `onCleanUp` function, ensuring that stale summaries aren't processed unnecessarily.

```typescript
export const summaryResource = (
  source: () => string,
  options: {
    summarizerOptions?: SummarizerCreateOptions;
    injector?: Injector;
  } = {},
): SummaryResource => {
  const injector = options.injector ?? inject(Injector);
  const destroyRef = injector.get(DestroyRef);
  const factory = injector.get(SummarizerFactory);
  const summarizerOptions = options.summarizerOptions;

  const state = signal<ResourceSnapshot<string>>({ status: 'idle', value: '' });
  const summarizerAvailability = signal<Availability>('unavailable');

  let initialized = false;
  let activeSummarization: Promise<string> | null = null;

  const initialize = async () => {
    //...

    effect(
      (onCleanUp) => {
        const input = source();
        if (!input.trim()) {
          state.set({ status: 'idle', value: '' });
          return;
        }

        const abortController = new AbortController();
        onCleanUp(() => {
          abortController.abort();
        });

        const summarizePromise = summarizer.summarize(input, { signal: abortController.signal });
        activeSummarization = summarizePromise;


        state.set({ status: 'loading', value: '' });
        summarizePromise
          .then((result) => {
            // Only reflect the latest Promise to avoid overwriting the new state with older summarize results.
            if (activeSummarization === summarizePromise) {
              state.set({ status: 'resolved', value: result });
            }
          })
          .catch((error) => {
            if (activeSummarization === summarizePromise) {
              state.set({ status: 'error', error });
            }
          });
      },
      { injector },
    );
  };

  //...

  return {
    ...resourceFromSnapshots(state),
    summarizerAvailability,
    initialize,
  };
};
```

Combining these pieces results in the `summaryResource` shown at the beginning. If you'd like to read the complete source code, you can find it on StackBlitz or GitHub.

https://github.com/lacolaco/angular-built-in-ai/blob/main/src/app/summarized.resource.ts

## Summary

- I prototyped `summaryResource` to reactively handle Chrome's Built-in AI Summarizer API using Angular's Resource API and Signals.
- `SummaryResource` extends `Resource<string>` and provides `summarizerAvailability`, which indicates whether the Summarizer is available, along with `initialize()` to initialize it from a user action.
- Because on-demand model downloads require user activation, the design either automatically initializes based on `availability` or allows calling `initialize()` explicitly from a button or similar UI.
- In the implementation, `SummarizerFactory` can be swapped via DI, allowing fallback to a Noop implementation in unsupported environments.
- Input text summarization is subscribed to via `effect`, and using `AbortController` along with a guard that only reflects the latest Promise allows it to follow input updates while avoiding redundant processing and race conditions.