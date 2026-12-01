---
title: 'Angular: A Map of the Resource API Family'
slug: 'angular-resource-apis-system'
icon: ''
created_time: '2026-07-12T00:57:00.000Z'
last_edited_time: '2026-07-12T13:16:00.000Z'
tags:
  - 'Signals'
published: true
locale: 'en'
canonical_url: 'https://zenn.dev/lacolaco/articles/angular-resource-apis-system'
channels:
  - 'Angular'
  - 'Code'
notion_url: 'https://app.notion.com/p/Angular-Resource-API-39a3521b014a80debcf4cc76adf1cce6'
features:
  katex: false
  mermaid: false
  tweet: false
auto_translated_from: '6310dc09eac8c91f5d05b7bb7d1578797a8fd99e9ccd508416643b1a49fcd618'
---

In this article, I will give an overview of the relationships within the Resource API family, which reached stability in Angular v22.

## The Resource API Family

As of v22, the main public APIs included in the Resource API are the following:

- `Resource<T>` interface
- `WritableResource<T>` interface
- `ResourceSnapshot<T>` interface
- `resourceFromSnapshots` function
- `resource` function
- `httpResource` function

![image](/images/angular-resource-apis-system/CleanShot_2026-07-11_at_11.51.182x.fdf21ad17d3f63fd.png)

Let's walk through these APIs one by one and see how they fit into the API family.

## The `Resource<T>` Interface

This interface sits at the center of the API family. Broadly speaking, the Resource API family can be divided into APIs representing Resource objects and factory APIs for creating Resource objects. The `Resource<T>` interface is the base type common to all Resource objects, and it is also the return type of the factory APIs.

https://angular.dev/api/core/Resource

```typescript
export interface Resource<T> {
  readonly value: Signal<T>;
  readonly status: Signal<ResourceStatus>;
  readonly error: Signal<Error | undefined>;
  readonly isLoading: Signal<boolean>;
  readonly snapshot: Signal<ResourceSnapshot<T>>;

  hasValue(this: T extends undefined ? this : never): this is Resource<Exclude<T, undefined>>;
  hasValue(): boolean;
}
```

As you can see, `Resource<T>` is read-only, and its responsibility is to return the value and status held by that Resource as Signal types. Any object that conforms to this interface can be considered a Resource object. If you write code that accepts a Resource object as an argument to perform some operation, that argument will require the `Resource<T>` type.

## The `WritableResource<T>` Interface

The `WritableResource<T>` interface extends `Resource<T>`, with the difference being that it supports writing. The `value` field is of type `WritableSignal<T>`, and it also provides `set` and `update` methods. You can also convert it to a read-only `Resource<T>` using the `asReadonly` method. Furthermore, the `reload` method re-executes the last resource resolution, which also updates `value` internally. In short, `WritableResource<T>` allows the consumer to trigger value updates.

```typescript
export interface WritableResource<T> extends Resource<T> {
  readonly value: WritableSignal<T>;

  set(value: T): void;
  update(updater: (value: T) => T): void;
  asReadonly(): Resource<T>;
  reload(): boolean;
}
```

https://angular.dev/api/core/ResourceRef

![image](/images/angular-resource-apis-system/image.ff98702a7dff205e.png)

## The `ResourceSnapshot<T>` Interface

The `ResourceSnapshot<T>` interface represents an immutable object that captures the state contained within a Resource object at a specific point in time. Specifically, it consists of a `status` field indicating the resolution status of the value by the Resource, along with additional fields corresponding to each status. While a Resource is an object whose state changes asynchronously, that state is always a so-called **Discriminated Union** type that matches one of these snapshot types.

```typescript
export type ResourceSnapshot<T> =
  | {readonly status: 'idle'; readonly value: T}
  | {readonly status: 'loading' | 'reloading'; readonly value: T}
  | {readonly status: 'resolved' | 'local'; readonly value: T}
  | {readonly status: 'error'; readonly error: Error};
```

https://angular.dev/api/core/ResourceSnapshot

The `snapshot` field of `Resource<T>` returns the state at the time it is called as an object of type `ResourceSnapshot<T>`.

![image](/images/angular-resource-apis-system/image.7f6a2e84c7c8d5a2.png)

## The `resourceFromSnapshots` Function

The fact that any state `Resource<T>` can take can always be extracted as a `ResourceSnapshot<T>` means you could say that the continuous progression of `ResourceSnapshot<T>` is what `Resource<T>` actually is. In other words, `Resource<T>` is essentially a `Signal<ResourceSnapshot<T>>`.

The `resourceFromSnapshots` function expresses this directly. It takes a function that returns a `ResourceSnapshot<T>` as its argument. If the argument is a `Signal<ResourceSnapshot<T>>`, it is subscribed to internally and automatically reflected in the state of `Resource<T>`. Because the source is the source of truth for the state, what gets returned is a read-only Resource object.

```typescript
function resourceFromSnapshots<T>(
  source: () => ResourceSnapshot<T>,
): Resource<T>;
```

https://angular.dev/api/core/resourceFromSnapshots

```typescript
  const source = signal<ResourceSnapshot<string>>({status: 'idle', value: ''});
  const res = resourceFromSnapshots(source);
  expect(res.status()).toEqual('idle');
  expect(res.value()).toEqual('');
  expect(res.isLoading()).toBeFalse();
  expect(res.hasValue()).toBeTrue();

  // Update snapshot
  source.set({status: 'loading', value: 'alpha'});
  expect(res.status()).toEqual('loading');
  expect(res.value()).toEqual('alpha');
  expect(res.isLoading()).toBeTrue();
  expect(res.hasValue()).toBeTrue();

```

You have complete freedom in how you create the source Signal—whether you use `signal`, `input`, `linkedSignal`, or `computed`. As long as it ultimately results in a `Signal<ResourceSnapshot<T>>`, anything works. If you want to create a Resource object tailored to your specific use case, this approach is quite straightforward. Of course, if the built-in factory APIs discussed below suffice, using those is perfectly fine.

![image](/images/angular-resource-apis-system/image.fde3b6c4bcd8bb56.png)

## The `resource` Function

The `resource` function is a built-in Resource factory API. Unlike the `resourceFromSnapshots` function, it returns a readable and writable Resource object based on declarative options. `ResourceRef<T>` is essentially the same as `WritableResource<T>`.

```typescript
function resource<T, R>(
  options: ResourceOptions<T, R> & { defaultValue: NoInfer<T> },
): ResourceRef<T>;
```

https://angular.dev/api/core/resource

I will skip how to use the API itself since you can find that in the documentation, but broadly speaking, there are two ways to configure a Resource object: one using a Loader that returns a Promise, and another using a Loader that returns a Stream. By Stream here, it means a sequence of values—specifically, a `Signal<ResourceStreamItem<T>>`. `ResourceStreamItem<T>` specifically refers to `{value: T} | {error: Error}`.

```typescript
const userId: Signal<string> = getUserId();

// Promise-based Loader
const userResource = resource({
  params: () => ({id: userId()}),
  loader: ({params}): Promise<User> => fetchUser(params),
});

// Signal-based Streaming Loader
const chunkedMessageResource = resource({
  params: () => ({id: messageId()}),
  stream: ({params}): Signal<ResourceStreamItem<string>> => {
    const message = signal<string>('');
    chunkedMessage(params).subscribe({
      next: (chunk) => {
        message.update(item => ({ value: item.value + chunk }));
      },
      error: (err) => message.set({ error: err }),
    });
  },
});
```

If you have a use case that requires writing values multiple times rather than the Promise model where resolution completes in a single step, you can configure it with a Stream-based Loader. However, for this use case, `resourceFromSnapshots` mentioned earlier is generally more versatile and easier to use, and personally, I wouldn't be surprised if this option disappears eventually. Unless you have a specific reason, it is probably best to limit using the `resource` function to when you have a Promise-based Loader.

![image](/images/angular-resource-apis-system/image.bd16716569684d27.png)

## The `httpResource` Function

The last one, the `httpResource` function, is a built-in Resource factory API like `resource`, but with a more focused scope. As the name suggests, it is a factory for configuring a Resource whose value is resolved via HTTP requests. It accepts a function that resolves the `url`, and you can obtain the response fetched internally using Angular's HttpClient as a Resource object. Because its purpose is clear, you shouldn't have much trouble deciding when to use it over the other Resource factories.

```typescript
function httpResource<T>(
  url: (ctx: ResourceParamsContext) => string | undefined, 
  options: HttpResourceOptions<T, unknown> & { defaultValue: NoInfer<T>; }
): HttpResourceRef<T>;

const userId = signal<string>('id');
const user = httpResource(() => `/api/user/${userId()}`);
```

https://angular.dev/api/common/http/httpResource

The `HttpResourceRef<T>` interface adds HTTP-specific state to `WritableResource<T>`. Because `value` is managed by `WritableResource<T>`, it is readable and writable, but response headers and status codes are read-only. It is also worth noting that calling `asReadonly` turns it into a plain `Resource<T>`, losing the HTTP-specific information.

```typescript
export interface HttpResourceRef<T> extends WritableResource<T>, ResourceRef<T> {
  readonly headers: Signal<HttpHeaders | undefined>;
  readonly statusCode: Signal<number | undefined>;
  readonly progress: Signal<HttpProgressEvent | undefined>;
}
```

![image](/images/angular-resource-apis-system/image.d794691b3e377a98.png)

## Summary

![image](/images/angular-resource-apis-system/image.016a63cf56466503.png)

I have summarized the relationships among the main APIs covered so far. Centered around `Resource<T>`, derived interfaces and corresponding factory functions are provided built-in. At the same time, implementations of these interfaces are interchangeable. The built-in factory APIs are not something magical; the design is left open so that you can create implementations specialized for individual use cases. Keeping these relationships in mind will likely help you make good use of the Resource API.