---
title: 'Angular v22: Explanation of debounced Resource'
slug: 'angular-debounced-resource'
icon: ''
created_time: '2026-04-08T02:03:00.000Z'
last_edited_time: '2026-04-28T10:40:00.000Z'
tags:
  - 'Signals'
  - 'State Management'
published: true
locale: 'en'
canonical_url: 'https://zenn.dev/lacolaco/articles/angular-debounced-resource'
channels:
  - 'Angular'
  - 'Code'
notion_url: 'https://www.notion.so/Angular-v22-debounced-Resource-3253521b014a8157a3b6d0d63eae2c6e'
features:
  katex: false
  mermaid: false
  tweet: false
auto_translated_from: 'fbb1cf21b115402c9c42c364822ee19af3e801bdde8f216ac8ae986549ef00df'
---

In Angular v22, `debounced` is expected to be newly added to the Signals API family. In this post, I'll explain the use cases and mechanism of this API.

https://github.com/angular/angular/commit/b918beda323eefef17bf1de03fde3d402a3d4af0

## `debounced()`

When changes to a source `Signal` occur frequently, the `debounced` function returns a `Resource` object with a set waiting time. After the source changes, if no additional changes occur during that waiting time, the value is settled. The mental model is similar to `debounce` in jQuery or RxJS.

```typescript
export function debounced<T>(
  source: () => T,
  wait: NoInfer<number | ((value: T, lastValue: ResourceSnapshot<T>) => Promise<void> | void)>,
  options?: NoInfer<DebouncedOptions<T>>,
): Resource<T>
```

The following pseudo-code illustrates this behavior. While a Signal is a data model that always returns values synchronously, what the `debounced` function returns is a Resource object. Its `value` property returns a Signal that does not change during the waiting period. During the waiting period, the Resource's `isLoading` property also becomes `true`.

```typescript
const source = signal('initial');
const res = debounced(source, 200);

source(); // => initial
res.value(); // => initial
res.isLoading(); // => false

source.set('updated');
source(); // => updated
res.value(); // => initial
res.isLoading(); // => true

tick(200);

source(); // => updated
res.value(); // => updated
res.isLoading(); // => false
```

A concrete use case would likely be integration with Signal Forms. In scenarios where an HTTP request is triggered based on a Signal bound to a text field, you'll want to debounce the user's input. For example, you can use it like this to create an HTTP Resource that calls the API with the value after waiting for a 200ms delay on username field inputs:

```typescript
const usernameForm = form(signal('foobar'));
const res = httpResource(() => `/api/users/${debounced(usernameForm.value, 200)}`);
```

A similar use case is async validation in Signal Forms. As a built-in feature, a `debounce` option has been added to the `validateHttp` function, which debounces form value updates before running validation over HTTP. Under the hood, the `debounced` function is called.

```typescript
const usernameForm = form(
  signal('foobar'),
  (p) => {
    validateHttp(p, {
      request: ({value}) => `/api/check?username=${value()}`,
      debounce: 50, // Short debounce
      onSuccess: (available: boolean) => (available ? undefined : {kind: 'username-taken'}),
      onError: () => null,
    });
  },
  {injector},
);
```

https://github.com/angular/angular/commit/24e52d450d201e3da90bb64f84358f9eccd7877d#diff-40702c7e3d12dc92f4ddf6e85452d6359479f4c0fc98ef0bb7c2e086cbeb0bb0

This should give a decent overview of what the debounced function is like. From here, let's look into its mechanism.

## Mechanism

Just like the example I wrote about recently wrapping Firestore, `Resource` is an interface, and how you construct it is entirely up to you. Even without using the built-in `resource` or `httpResource` functions, you can still create objects that conform to the `Resource` interface. While the actual `debounced` function in the framework has a complex implementation that includes fine-grained internal error handling, let's understand the mechanism by building our own simplified, simple `debounced` function.

First, as a baseline, let's build a function that returns a `Resource` that does nothing. In Angular v21.2 and later, you can use the `resourceFromSnapshots` function to turn a Signal of a specific type into a Resource.

```typescript
function debounced<T>(source: () => T): Resource<T> {
  const state = signal<ResourceSnapshot>({
    status: 'resolved',
    value: untracked(() => source()),
  });
  return resourceFromSnapshots(state);
}
```

https://angular.dev/api/core/resourceFromSnapshots

With just this, changes to `source` won't propagate to the Resource. We need to use `effect` to update `state` whenever `source` changes.

```typescript
function debounced<T>(source: () => T): Resource<T> {
  const state = signal<ResourceSnapshot>({
    status: 'resolved',
    value: untracked(() => source()),
  });
  
  effect(() => {
    const changedValue = source();
    
    state.set({
      status: 'resolved',
      value: changedValue,
    });
  });
  
  return resourceFromSnapshots(state);
}
```

Next, let's introduce a waiting time. We'll receive the interval as an argument and pass it to `setTimeout` to delay reflecting the value in `state`. While it's delayed, we'll keep `state` in a `loading` state.

```typescript
function debounced<T>(source: () => T, wait: number): Resource<T> {
  const state = signal<ResourceSnapshot>({
    status: 'resolved',
    value: untracked(() => source()),
  });
  
  effect(() => {
    const changedValue = source();
    
    setTimeout(()=> {
      state.set({
        status: 'resolved',
        value: changedValue,
      });
    }, wait);
    
    state.set({
      status: 'loading',
      value: state.value(),
    });
  });
  
  return resourceFromSnapshots(state);
}
```

Right now, this just delays the update. If an additional change fires during the waiting period, we need to discard the in-progress wait and wait anew for the value to settle. To track this asynchronous state, let's introduce local variables called `activePromise` and `pendingValue`. Inside the delayed callback from `setTimeout`, if `active` matches, it means no additional changes have occurred.

```typescript
function debounced<T>(source: () => T, wait: number): Resource<T> {
  const state = signal<ResourceSnapshot>({
    status: 'resolved',
    value: untracked(() => source()),
  });
  
  effect(() => {
    const changedValue = source();
    
    const waiting = new Promise(resolve => {
      setTimeout(resolve, wait)
    });
    
    const activePromise = waiting;
    const pendingValue = changedValue;
    
    waiting.then(() => {
      // If there is an interrupting change, activePromise will not match
      if (waiting === activePromise) {
        state.set({
          status: 'resolved',
          value: pendingValue,
        });
      }
    });
    
    state.set({
      status: 'loading',
      value: state.value(),
    });
  });
  
  return resourceFromSnapshots(state);
}
```

And with that, our simplified `debounced` function is complete. Although it differs from the actual framework implementation in the details, the basic design works like this. Under the hood, it's quite simple, just managing state with a Promise and a timer.

What I want to highlight is that writing a function that returns a `Resource` type is easy. When you want to integrate asynchronous processing into Signals, even if the built-in APIs don't fit your needs perfectly, the barrier to rolling your own is low. One example of that was turning a Firestore Collection into a Resource in my previous post.

https://blog.lacolaco.net/posts/angular-firestore-resource-signal

## Summary

- `debounced()`, planned for introduction in Angular v22, takes a frequently changing Signal as input and returns a `Resource` that emits a settled value once the value has stabilized for a set period of time.
- Typical use cases involve "input debouncing," such as HTTP Resources bound to form inputs or async validation in Signal Forms.
- The key points of the implementation are observing input changes with `effect`, managing the latest wait with a timer and a Promise, and updating `ResourceSnapshot` to `resolved` once settled.
- Creating functions that return a `Resource` type is not difficult. It's a handy interface for integrating asynchronous data sources into Signals.