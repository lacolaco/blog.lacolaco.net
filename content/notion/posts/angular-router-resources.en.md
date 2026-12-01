---
title: 'Angular: Router Resources Explained'
slug: 'angular-router-resources'
icon: ''
created_time: '2026-10-11T12:18:00.000Z'
last_edited_time: '2026-10-11T15:47:00.000Z'
tags:
  - 'Signals'
  - 'Angular Router'
published: true
locale: 'en'
canonical_url: 'https://zenn.dev/lacolaco/articles/angular-router-resources'
channels:
  - 'Code'
  - 'Angular'
notion_url: 'https://app.notion.com/p/Angular-Router-Resources-3f13521b014a80f49acefae0cf5204c7'
features:
  katex: false
  mermaid: false
  tweet: false
auto_translated_from: 'a57046108b3549eb4f04b9ac34fba8bf0f35070d7aa592796b70ef27cbadbcc8'
---

Released in Angular v22.2, **Router Resources** is the long-awaited API providing full-fledged integration between the Router and Signals. In this article, I'll explain its basic usage through concrete use cases.

https://angular.dev/guide/routing/data-fetching-with-resources

## How to Use Router Resources

### Blocking Data Fetching on Navigation

The most typical use case is fetching data upon Router navigation, waiting for the data to be ready before moving to the page. Previously, Observable- or Promise-based data resolvers handled this, but an intuitive API has now been introduced to replace that role in a Signal-based manner. Let's look at this concretely by comparing the old and new code.

Take the case of fetching user data using an ID in the URL path during a page transition. Traditionally, you would declare a resolver function like this, and the component would receive the fetched user data:

```typescript
// app.config.ts
import { ApplicationConfig } from '@angular/core';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { routes } from './app.routes';

export const appConfig: ApplicationConfig = {
  providers: [provideRouter(routes, withComponentInputBinding())],
};

// app.routes.ts
import { ResolveFn, Routes } from '@angular/router';
import { UserProfile } from './user-profile';
import { User, UserService } from './user.service';

const userResolver: ResolveFn<User> = (route) => {
  const userService = inject(UserService);
  const userId = route.paramMap.get('id')!;
  return userService.getUser(userId);
};

export const routes: Routes = [
  {
    path: 'users/:id',
    component: UserProfile,
    resolve: { user: userResolver },
  },
];
```

The component receives the fetched `User` as an input signal via `withComponentInputBinding`. This is typical data fetching on navigation using a data resolver.

```typescript
// user-profile.ts
import { Component, input } from '@angular/core';
import { User } from './user.service';

@Component({
  selector: 'app-user-profile',
  template: `
    <h2>{{ user().name }}</h2>
  `,
})
export class UserProfile {
  readonly user = input.required<User>();
}
```

Rewriting this with Router Resources looks like the following. First, to use Router Resources, you add `withRouterResources()` to the Router configuration. Then, instead of a data resolver, you declare a function on the `Route.resources` property. This function takes a `ResourceContext` object as an argument and returns a key-value object of resources. `ResourceContext` holds various parameters as Signals; for example, `ctx.params()` is a Signal containing the path parameters. Because the component receives the resolved `value()` of the resource, no changes are needed—it can stay exactly the same code as with the data resolver.

```typescript
// app.config.ts
import { ApplicationConfig } from '@angular/core';
import {
  provideRouter,
  withComponentInputBinding,
  withRouterResources,
} from '@angular/router';
import { routes } from './app.routes';

export const appConfig: ApplicationConfig = {
  providers: [
    provideRouter(
      routes,
      withComponentInputBinding(),
      withRouterResources(), // Added
    ),
  ],
};

// app.routes.ts
import { inject, resource } from '@angular/core';
import { Routes } from '@angular/router';
import { UserProfile } from './user-profile';
import { UserService } from './user.service';

export const routes: Routes = [
  {
    path: 'users/:id',
    component: UserProfile,
    resources: (ctx) => {
      const userService = inject(UserService);
      return {
        user: resource({
          params: () => ctx.params()['id'] as string,
          loader: ({ params: id }) =>
            userService.getUser(id),
        }),
      };
    },
  },
];
```

In this example, the data resolver was replaced by Router Resources, but if it were just a drop-in replacement, a new API wouldn't really be necessary. From here on, let's look at the advantages that only Router Resources can offer.

### Non-blocking Data Fetching

The behavior of data resolvers is **blocking**, meaning the page transition only occurs after data fetching completes. While this helps keep state consistent before navigating to a page that requires data, it has several drawbacks. One is user experience: the user waits on the previous page while data is fetched, making the screen feel frozen. It is difficult to manage that wait time with skeletons or loading UI. Another drawback is code fragmentation. Because data resolvers are always blocking, non-blocking data fetching has to be written in the component. Even though both share the same concern—fetching data associated with a page transition—the code ends up scattered.

Router Resources allows you to **choose whether data fetching is blocking or non-blocking**. This lets you consolidate data fetching code associated with Router-dependent page transitions in one place. Let's take a closer look.

Unlike the previous example, suppose we want to show a loading indicator while fetching user data, display an error if it fails, and display the user information once retrieved. With the traditional API, the component receives path parameters as input signals via `withComponentInputBinding`, and creating a resource that uses them as parameters also becomes the component's responsibility.

```typescript
// user-profile.ts
import { Component, inject, resource } from '@angular/core';
import { UserService } from './user.service';

@Component({
  template: `
    @if (userResource.isLoading()) {
      <p>Loading...</p>
    } @else if (userResource.error()) {
      <p>Failed to load user.</p>
    } @else if (userResource.value(); as user) {
      <h2>{{ user.name }}</h2>
      <p>ID: {{ user.id }}</p>
    }
  `,
})
export class UserProfile {
  private readonly userService = inject(UserService);
  private readonly id = input.required<string>(); // users/:id

  readonly userResource = resource({
    params: () => this.id(),
    loader: ({ params: id }) =>
      this.userService.getUser(id),
  });
}
```

```typescript
// app.routes.ts
import { Routes } from '@angular/router';
import { UserProfile } from './user-profile';

export const routes: Routes = [
  { path: 'users/:id', component: UserProfile },
];
```

With Router Resources, this looks as follows. You create the resource in the route configuration's `resources` function, but unlike the earlier example, you wrap the resource with the `nonBlocking` function. Doing this means the component receives not the `value()` fetched by the resource, but **the resource object itself**. In other words, rather than `user`, it receives `userResource`.

```typescript
// app.routes.ts
import { inject, resource } from '@angular/core';
import { nonBlocking, Routes } from '@angular/router';
import { UserProfile } from './user-profile';
import { UserService } from './user.service';

export const routes: Routes = [
  {
    path: 'users/:id',
    component: UserProfile,
    resources: (ctx) => {
      const userService = inject(UserService);
      return {
        userResource: nonBlocking(
          resource({
            params: () => ctx.params()['id'] as string | undefined,
            loader: ({ params: id }) =>
              userService.getUser(id),
          }),
        ),
      };
    },
  },
];
```

From the start, the component **receives the resource object as an input signal**. Because the resource object also holds the data fetching status, errors, and so forth, it can handle UI transitions according to the state just as before. It's also worth noting that the concern of data fetching disappears from the component, eliminating dependencies on services. With Router Resources, the component can achieve a higher degree of separation as a presentation layer. The internal details of how data is fetched are hidden behind the resource.

```typescript
// user-profile.ts
import { Component, input, Resource } from '@angular/core';
import { User } from './user.service';

@Component({
  template: `
    @let res = userResource();
    @if (res.isLoading()) {
      <p>Loading...</p>
    } @else if (res.error()) {
      <p>Failed to load user.</p>
    } @else if (res.value(); as user) {
      <h2>{{ user.name }}</h2>
      <p>ID: {{ user.id }}</p>
    }
  `,
})
export class UserProfile {
  readonly userResource = input.required<Resource<User | undefined>>();
}
```

### Parallel Execution of Data Fetching Across Parent and Child Routes

Another advantage of Router Resources is that data fetching across multiple routes can be executed in parallel. Data resolvers run sequentially from parent route to child route. Even when there are no dependencies between the data fetches, the child must wait for the parent to complete.

Let's take a page displaying a user profile and a list of posts as an example. The parent route fetches user information, and the child route fetches that user's post list. Both can be fetched as long as the ID from the URL is known, and there is no need to wait for user info to finish loading before fetching posts.

```typescript
// app.routes.ts
import { inject } from '@angular/core';
import { ResolveFn, Routes } from '@angular/router';
import { UserPage } from './user-page';
import { UserPosts } from './user-posts';
import { User, UserService } from './user.service';
import { Post, PostService } from './post.service';

const userResolver: ResolveFn<User> = (route) => {
  const userService = inject(UserService);
  const userId = route.paramMap.get('id')!;
  return userService.getUser(userId);
};

const postsResolver: ResolveFn<Post[]> = (route) => {
  const postService = inject(PostService);
  const userId = route.paramMap.get('id')!;
  return postService.getPosts(userId);
};

export const routes: Routes = [
  {
    path: 'users/:id',
    component: UserPage,
    resolve: { user: userResolver },
    children: [
      {
        path: '',
        component: UserPosts,
        resolve: { posts: postsResolver },
      },
    ],
  },
];
```

`UserPage` displays user information and a `RouterOutlet`, inside of which `UserPosts` displays the list of posts. Because a child route with an empty path inherits parent path parameters, the child can also use the same `id`. As in previous examples, the components receive the fetched `user` and `posts` respectively via `withComponentInputBinding`. In this setup, if fetching user info takes 200 ms and fetching posts takes 300 ms, you end up waiting a total of 500 ms for data fetching.

Replacing this with Router Resources looks like the following. Router Resources **loads resources of matched parent and child routes in parallel**. Since fetching user info and the post list proceeds concurrently, in the previous example the data fetching wait time is not a total of 500 ms, but around 300 ms, corresponding to the slower one.

```typescript
// app.routes.ts
import { inject, resource } from '@angular/core';
import { ResourceContext, Routes } from '@angular/router';
import { UserPage } from './user-page';
import { UserPosts } from './user-posts';
import { UserService } from './user.service';
import { PostService } from './post.service';

const userResource = (ctx: ResourceContext) => {
  const userService = inject(UserService);
  return resource({
    params: () => ctx.params()['id'] as string,
    loader: ({ params: id }) =>
      userService.getUser(id),
  });
};

const postsResource = (ctx: ResourceContext) => {
  const postService = inject(PostService);
  return resource({
    params: () => ctx.params()['id'] as string,
    loader: ({ params: id }) =>
      postService.getPosts(id),
  });
};

export const routes: Routes = [
  {
    path: 'users/:id',
    component: UserPage,
    resources: (ctx) => ({ user: userResource(ctx) }),
    children: [
      {
        path: '',
        component: UserPosts,
        resources: (ctx) => ({ posts: postsResource(ctx) }),
      },
    ],
  },
];
```

#### Appendix: Depending on a Parent Route's Resource

Consider a case where a child route fetches a post list using an organization ID contained in the user information fetched by the parent route. In this case, URL parameters alone are not sufficient to determine the fetch conditions, and the child depends on the parent's resource. As of v22.2.0, Router Resources has no API to reference a parent route's resource from the context of the `resources` function, but [PR #70587](https://github.com/angular/angular/pull/70587) addressing this use case is currently in progress.

In this draft, `ResourceContext.resources` is exposed to inherit ancestor routes' resources, allowing you to extract resources declared in a parent via `ctx.resources()`. Rewriting the previous `postsResource` according to this proposal looks like the following. In this example, assume `User` has an `organizationId`, and the post retrieval service takes that ID.

```typescript
// app.routes.ts
import { inject, Resource, resource } from '@angular/core';
import { ResourceContext } from '@angular/router';
import { User } from './user.service';
import { PostService } from './post.service';

const postsResource = (ctx: ResourceContext) => {
  const postService = inject(PostService);
  return resource({
    params: ({ chain }) => {
      const userResource = ctx.resources()['user'] as Resource<User | undefined>;
      return chain(userResource)?.organizationId;
    },
    loader: ({ params: organizationId }) =>
      postService.getPostsByOrganization(organizationId),
  });
};
```

### Reloading Without Re-navigation

Consider a case where you edit a name in a user list and want to refetch the list after saving. Rather than displaying the saved value directly, you want to reflect the data updated on the server back into the list. In this example, assume `UserService.getUsers()` returns the list as `Promise<User[]>`, and `saveUser(user)` saves the user information and returns `Promise<void>`.

When the list is fetched using a data resolver, refetching after saving also requires navigation. You specify `onSameUrlNavigation: 'reload'` to handle navigation to the same URL, and `runGuardsAndResolvers: 'always'` to re-run resolvers even if path parameters haven't changed. With this approach, updating the list after saving also re-evaluates route matching and guards.

```typescript
// app.routes.ts
import { inject } from '@angular/core';
import { ResolveFn, Routes } from '@angular/router';
import { UserList } from './user-list';
import { User, UserService } from './user.service';

const usersResolver: ResolveFn<User[]> = () => {
  const userService = inject(UserService);
  return userService.getUsers();
};

export const routes: Routes = [
  {
    path: 'users',
    component: UserList,
    resolve: { users: usersResolver },
    runGuardsAndResolvers: 'always',
  },
];

// user-list.ts
import { Component, inject, input } from '@angular/core';
import { Router } from '@angular/router';
import { User, UserService } from './user.service';

@Component({
  template: `
    @for (user of users(); track user.id) {
      <input #name [value]="user.name" />
      <button (click)="saveUser(user, name.value)">Save</button>
    }
  `,
})
export class UserList {
  readonly users = input.required<User[]>();
  private readonly userService = inject(UserService);
  private readonly router = inject(Router);

  async saveUser(user: User, name: string) {
    await this.userService.saveUser({ ...user, name });
    await this.router.navigateByUrl(this.router.url, {
      onSameUrlNavigation: 'reload',
    });
  }
}
```

With Router Resources, all you need to do is call `reload()` on the list resource after saving completes.

```typescript
// app.routes.ts
import { inject, resource } from '@angular/core';
import { Routes } from '@angular/router';
import { UserList } from './user-list';
import { UserService } from './user.service';

const usersResource = () => {
  const userService = inject(UserService);
  return resource({
    loader: () => userService.getUsers(),
  });
};

export const routes: Routes = [
  {
    path: 'users',
    component: UserList,
    resources: () => ({ users: usersResource() }),
  },
];

// user-list.ts
import { Component, inject, input } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { User, UserService } from './user.service';

@Component({
  template: `
    @for (user of users(); track user.id) {
      <input #name [value]="user.name" />
      <button (click)="saveUser(user, name.value)">Save</button>
    }
  `,
})
export class UserList {
  readonly users = input.required<User[]>();
  private readonly userService = inject(UserService);
  private readonly usersResource =
    inject(ActivatedRoute).resources?.['users']!;

  async saveUser(user: User, name: string) {
    await this.userService.saveUser({ ...user, name });
    this.usersResource.reload();
  }
}
```

For blocking resources, only the fetch result is passed to the input signal, so the resource object is referenced from `ActivatedRoute.resources`. You wait for the save to complete before refetching the list, and the change in the fetched result is reflected in the input signal as well. While the save logic remains in the component, there is no need to duplicate the list fetching logic.

For non-blocking resources, you can directly call `reload()` on the received resource. However, as of 22.2.0, a type corresponding to resources with the `reload` method passed by the Router has not been exposed. For now, it is probably best to prepare your own type, as shown in the following example.

```typescript
// user-list.ts
import { Component, inject, input, Resource } from '@angular/core';
import { User, UserService } from './user.service';

type RouteResource<T> = Resource<T> & { reload(): boolean };

@Component({
  template: `
    @let res = usersResource();
    @if (res.isLoading()) {
      <p>Loading...</p>
    } @else if (res.error()) {
      <p>Failed to load users.</p>
    } @else if (res.value(); as users) {
      @for (user of users; track user.id) {
        <input #name [value]="user.name" />
        <button (click)="saveUser(user, name.value)">Save</button>
      }
    }
  `,
})
export class UserList {
  readonly usersResource = input.required<RouteResource<User[] | undefined>>();
  private readonly userService = inject(UserService);

  async saveUser(user: User, name: string) {
    await this.userService.saveUser({ ...user, name });
    this.usersResource().reload();
  }
}
```

### Reactive Data Fetching Based on Query Parameters

Consider a case where search criteria change on the same page, updating search results accordingly. Suppose the user search page URL is `/users?q=alice`, with the search term stored in query parameter `q`. Changing the search term changes the URL to `/users?q=bob`, updating search results while continuing to use the same component. In this example, assume `UserService.searchUsers(q)` returns the search results as `Promise<User[]>`.

Previously, the component would receive the query parameter as an input signal and hold a resource using it as the fetch condition.

```typescript
// user-search.ts
import { Component, inject, input, linkedSignal, resource } from '@angular/core';
import { form, FormField } from '@angular/forms/signals';
import { RouterLink } from '@angular/router';
import { UserService } from './user.service';

@Component({
  imports: [RouterLink, FormField],
  template: `
    <input type="search" [formField]="searchForm.q" />
    <button [routerLink]="[]" [queryParams]="{ q: searchForm.q().value() }">Search</button>
    
    @let res = usersResource;
    @if (res.isLoading()) {
      <p>Loading...</p>
    } @else if (res.error()) {
      <p>Failed to load users.</p>
    } @else if (res.value(); as users) {
      @for (user of users; track user.id) {
        <p>{{ user.name }}</p>
      }
    }
  `,
})
export class UserSearch {
  readonly q = input<string>();
  readonly searchForm = form(linkedSignal(() => ({ q: this.q() ?? '' })));
  private readonly userService = inject(UserService);

  readonly usersResource = resource({
    params: () => this.q() ?? '',
    loader: ({ params: query }) =>
      this.userService.searchUsers(query),
  });
}

// app.routes.ts
import { Routes } from '@angular/router';
import { UserSearch } from './user-search';

export const routes: Routes = [
  { path: 'users', component: UserSearch },
];
```

With Router Resources, you read the search term from `ctx.queryParams()` and wrap the resource with `nonBlocking()`. Query parameter updates do not wait for the search to complete, and the resource fetches data in response to changes in the search term.

```typescript
// app.routes.ts
import { computed, inject, resource } from '@angular/core';
import { nonBlocking, ResourceContext, Routes } from '@angular/router';
import { UserSearch } from './user-search';
import { UserService } from './user.service';

const usersResource = (ctx: ResourceContext) => {
  const userService = inject(UserService);
  const q = computed(() => (ctx.queryParams()['q'] as string | undefined) ?? '');
  return resource({
    params: () => q(),
    loader: ({ params: query }) =>
      userService.searchUsers(query),
  });
};

export const routes: Routes = [
  {
    path: 'users',
    component: UserSearch,
    resources: (ctx) => ({ usersResource: nonBlocking(usersResource(ctx)) }),
  },
];
```

The component receives the resource as an input signal and displays the fetch status and search results just as before. The logic connecting search criteria to data fetching moves to the Router side, and the component no longer depends on the search service.

The important point here is that the resource **uses only the search term's `q` parameter as its fetch condition, not the entire query parameters**. It uses `computed` to convert only `q` into a Signal before reading it with the `params` function. Even if another query parameter toggling the display mode changes, as long as `q` remains the same, neither refetching nor re-rendering will occur. The fine-grained reactivity that is a benefit of Signals can be applied to URL state changes as well.

```typescript
// user-search.ts
import { Component, input, linkedSignal, Resource } from '@angular/core';
import { form, FormField } from '@angular/forms/signals';
import { RouterLink } from '@angular/router';
import { User } from './user.service';

@Component({
  imports: [RouterLink, FormField],
  template: `
    <input type="search" [formField]="searchForm.q" />
    <button [routerLink]="[]" [queryParams]="{ q: searchForm.q().value() }">Search</button>
    
    @let res = usersResource();
    @if (res.isLoading()) {
      <p>Loading...</p>
    } @else if (res.error()) {
      <p>Failed to load users.</p>
    } @else if (res.value(); as users) {
      @for (user of users; track user.id) {
        <p>{{ user.name }}</p>
      }
    }
  `,
})
export class UserSearch {
  readonly q = input<string>();
  readonly searchForm = form(linkedSignal(() => ({ q: this.q() ?? '' })));
  readonly usersResource = input.required<Resource<User[] | undefined>>();
}
```

### Data Fetching Using `httpResource`

With Router Resources, you can pass not only `resource()` but also resources created with `httpResource()`. When fetching user information via `GET /api/users/:id`, instead of writing a loader through a service, you can simply construct the request URL from path parameters. `httpResource()` executes an HTTP request in response to changes in the Signal read by the function returning the URL. In this example, user information is refetched when the ID changes.

```typescript
// app.routes.ts
import { httpResource } from '@angular/common/http';
import { computed } from '@angular/core';
import { nonBlocking, ResourceContext, Routes } from '@angular/router';
import { UserProfile } from './user-profile';
import { User } from './user.service';

const userResource = (ctx: ResourceContext) => {
  const id = computed(() => ctx.params()['id'] as string);
  return httpResource<User>(() => `/api/users/${encodeURIComponent(id())}`);
};

export const routes: Routes = [
  {
    path: 'users/:id',
    component: UserProfile,
    resources: (ctx) => ({ userResource: nonBlocking(userResource(ctx)) }),
  },
];
```

## Considerations

One consideration when using Router Resources is the challenge of type inference. As has been the case before, the resource name declared in the route configuration and the input name received by the component depend on **matching names**. Detecting mismatches via static type checking requires some effort.

For instance, consider a utility type like the following. We gather the resource declaration types and function in `user-profile.resources.ts`, and check that the resource names and types match using `satisfies`. The route configuration references that function, and the component imports and implements `UserProfileResourceInputs`, derived on the declaration side. With this, if you make a mistake with a resource declaration name, `satisfies` will error, and if you forget to declare `userResource` in the component or give it a different name or type, `implements` will raise an error. However, what can be checked is limited to the class property names and types; it cannot verify correctness regarding input `alias`es or the correspondence with the component specified for the route.

```typescript
// router-resource.types.ts
import type { InputSignal, Resource } from '@angular/core';

export type RouteResource<T> = Resource<T> & { reload(): boolean };

export type ResourceInputs<
  Blocking extends { [K in keyof Blocking]: Resource<unknown> },
  NonBlocking extends { [K in keyof NonBlocking]: Resource<unknown> },
> = {
  readonly [K in keyof Blocking]: InputSignal<ReturnType<Blocking[K]['value']>>;
} & {
  readonly [K in keyof NonBlocking]: InputSignal<NonBlocking[K]>;
};

// user-profile.resources.ts
import { inject, resource } from '@angular/core';
import { nonBlocking } from '@angular/router';
import type { ResourceContext } from '@angular/router';
import type { ResourceInputs, RouteResource } from './router-resource.types';
import { UserService } from './user.service';
import type { User } from './user.service';

export type UserResource = RouteResource<User | undefined>;

interface UserProfileBlockingResources {
  user: UserResource;
}

interface UserProfileNonBlockingResources {
  userResource: UserResource;
}

type UserProfileResources =
  UserProfileBlockingResources & UserProfileNonBlockingResources;

export type UserProfileResourceInputs = ResourceInputs<
  UserProfileBlockingResources,
  UserProfileNonBlockingResources
>;

const userResource = (ctx: ResourceContext) => {
  const userService = inject(UserService);
  return resource({
    params: () => ctx.params()['id'] as string,
    loader: ({ params: id }) => userService.getUser(id),
  });
};

export const userProfileResources = (ctx: ResourceContext) => ({
  user: userResource(ctx),
  userResource: nonBlocking(userResource(ctx)),
} satisfies UserProfileResources);

// app.routes.ts
import type { Routes } from '@angular/router';
import { UserProfile } from './user-profile';
import { userProfileResources } from './user-profile.resources';

export const routes: Routes = [
  {
    path: 'users/:id',
    component: UserProfile,
    resources: userProfileResources,
  },
];

// user-profile.ts
import { Component, input } from '@angular/core';
import type { UserProfileResourceInputs, UserResource } from './user-profile.resources';
import type { User } from './user.service';

@Component({
  template: `
    @if (user(); as user) {
      <p>ID: {{ user.id }}</p>
    }
    @let res = userResource();
    @if (res.isLoading()) {
      <p>Loading...</p>
    } @else if (res.error()) {
      <p>Failed to load user.</p>
    } @else if (res.value(); as user) {
      <h2>{{ user.name }}</h2>
    }
  `,
})
export class UserProfile implements UserProfileResourceInputs {
  readonly user = input.required<User | undefined>();
  readonly userResource = input.required<UserResource>();
}
```

## Summary

What I realized after actually exploring these use cases is that Router Resources lets you move concerns about data fetching channels outside of the component. You can handle data and its fetch state abstracted as resources without having knowledge of how it is fetched.

Even at the point of 22.2.0 where it is implemented as a developer preview, there are already many advantages to replacing data resolvers, and I think it will become an indispensable element when designing Signal-based applications. While some features are still lacking, actively using it and providing feedback should help make the framework even more refined.

The sample code used here is published on GitHub in a working form:

https://github.com/lacolaco/angular-router-resources-sandbox