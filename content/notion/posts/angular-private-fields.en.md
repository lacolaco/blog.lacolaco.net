---
title: 'Angular: Rethinking the Semantics of Private Fields'
slug: 'angular-private-fields'
icon: ''
created_time: '2026-09-24T22:56:00.000Z'
last_edited_time: '2026-09-24T22:56:00.000Z'
tags: []
published: true
locale: 'en'
canonical_url: 'https://zenn.dev/lacolaco/articles/angular-private-fields'
channels:
  - 'Angular'
  - 'Code'
notion_url: 'https://app.notion.com/p/Angular-3e53521b014a804c8c2fd56fecda60ed'
features:
  katex: false
  mermaid: false
  tweet: false
auto_translated_from: 'def982c101cc627c2db47f0e947acc5ded23b9a42de6c4367dec46c81ac668d2'
---

Starting with the Angular v22.2.0 update, the template compiler's behavior regarding private fields in component classes has changed. In this article, I'll summarize what changed and share my current thoughts on the semantics of field declarations that we need to rethink as a result.

## What Changed

In the Angular v22.2.0 update, class fields (member variables) declared with the `private` modifier can now be referenced from within a component's template.

[https://github.com/angular/angular/pull/70188](https://github.com/angular/angular/pull/70188)

Specifically, code like the following can now be run. Referencing a component's `name` field using interpolation syntax no longer causes a compilation error.

```typescript
import { Component } from '@angular/core';

@Component({
  selector: 'app-greeting',
  template: `<p>Hello, {{ name }}!</p>`,
})
export class GreetingComponent {
  private name = 'Angular';
}
```

Only fields declared with the `private` modifier have had this restriction relaxed; ECMAScript private fields using the `#` prefix still cannot be referenced, just as before, and will cause a compilation error.

```typescript
import { Component } from '@angular/core';

@Component({
  selector: 'app-greeting',
  // Error
  template: `<p>Hello, {{ #name }}!</p>`,
})
export class GreetingComponent {
  #name = 'Angular';
}
```

## Background of the Change

Behind this change is support for [`isolatedDeclarations`](https://www.typescriptlang.org/tsconfig/isolatedDeclarations.html), which was introduced in TypeScript 5.5. `isolatedDeclarations` guarantees that each file can be transformed into a type declaration file (`.d.ts`) independently without type checking.

Since an Angular component is usually an exported class, its `public` and `protected` members are included in the class's external type declarations. For example, suppose you declare a Signal referenced from the template like this:

```typescript
export class GreetingComponent {
  protected readonly name = signal('Angular');
}
```

Because `protected` members can be accessed by derived classes, they are part of the class's external types. Therefore, under `isolatedDeclarations`, an explicit type annotation becomes necessary, like this:

```typescript
export class GreetingComponent {
  protected readonly name: WritableSignal<string> = signal('Angular');
}
```

On the other hand, `private` members are implementation details of the class, so there is no need to expose their concrete types as an external API. Therefore, if template-only fields can be made `private`, you can avoid redundant type annotations that exist solely to generate declaration files, and simply rely on TypeScript's type inference.

```typescript
export class GreetingComponent {
  private readonly name = signal('Angular');
}
```

Previously, members referenced from a template could not be `private`. Because of this, when enabling `isolatedDeclarations`, developers had no choice but to add type annotations to fields exposed to templates. This change addresses that degradation in developer experience.

## Semantics of Component Class Fields

To choose appropriately among field declarations in a component class, it is necessary to clarify the semantics—what intention each type of field is declared with.

While I think there are differences depending on the project, the conventional, typical semantics would probably look something like this. Under the previous specifications, there was no difference at the functional level of an Angular component between private fields using the `private` modifier and those using the `#` prefix. As a result, there was no need to distinguish them semantically, and as long as a project decided on a policy of which one to use, there was no confusion.

- `public`: APIs exposed through paths where the class instance is accessed
  - Rarely needed in production code. While necessary when accessing the instance from a `ComponentFixture` in test code, it is unnecessary for DOM tests using tools like Testing Library.
- `protected`: Internal APIs accessed only within the component
  - Since inheritance is hardly ever used in component classes, these effectively function as private fields and can also be accessed from the template. **Fields declared for template binding** can basically just be `protected`.
- `private`: Internal APIs accessed only from class methods
  - Since they cannot be referenced from the template either, they are used for **injected dependency service fields or internal state that should be hidden from the view**.

Putting it all together, the following component implementation was a typical example up until now.

```typescript
import { Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';

@Component({
  selector: 'app-profile-editor',
  template: `
    <input
      #nameInput
      [value]="name()"
      (input)="name.set(nameInput.value)"
    />
    <button (click)="goBack()">戻る</button>
  `,
})
export class ProfileEditorComponent {
  // API for calling externally via the class instance
  public reset(): void {
    this.name.set('');
  }

  // Internal API referenced from the template
  protected readonly name = signal('');

  // Implementation details referenced only from class methods
  private readonly router = inject(Router);

  protected goBack(): void {
    this.router.navigate(['/profiles']);
  }
}
```

## Proposed Semantics Under the New Specification

Given this change, it seems natural to view the template not as something external to the component class, but as something that **makes up the component's implementation together with the class**.

Under this premise, each declaration can be used as follows:

- `public`: APIs exposed to consumers of the class instance
  - Used only when direct external access via the component instance is necessary.
- `protected`: APIs exposed to derived classes
  - Basically unused. There are use cases only in components designed for inheritance, which is extremely rare.
- `private`: APIs internal to the component
  - Usable from both the class and the template. Serves as the default form for state and methods referenced by the template.

In this arrangement, shifting the role of "internal APIs for templates"—which `protected` previously handled—to `private` avoids exposing concrete types in external type declarations, allowing us to leverage type inference even under `isolatedDeclarations`.

On the other hand, what should we do about implementation details that we don't want directly referenced from templates, such as dependent services or internal state? Broadly speaking, two approaches come to mind.

### Approach 1: Maintain Information Hiding Within the Component

One is to use TypeScript's `private` and ECMAScript's `#private` for different levels of visibility.

- `private`: APIs internal to the component, shared between the class and the template
- `#private`: Implementation details hidden even from the template and used only within the class body

```typescript
@Component({
  selector: 'app-user-list',
  template: `
    @for (user of users.value(); track user.id) {
      <button (click)="selectUser(user.id)">
        {{ user.name }}
      </button>
    }
  `,
})
export class UserListComponent {
  #http = inject(HttpClient);
  #selectedUserId = signal<string | null>(null);

  private readonly users = resource({
    loader: () =>
      firstValueFrom(
        this.#http.get<readonly User[]>('/api/users'),
      ),
  });

  private readonly selection =
    this.#selectedUserId.asReadonly();

  private selectUser(id: string): void {
    this.#selectedUserId.set(id);
  }
}
```

In this approach, we retain information hiding inside the component between what is "visible to the template" and "class body only." We expose only read-only Signals, Resources, and intended operations to the template, while locking away mutable state and low-level dependencies in `#private`. This directly continues the previous semantics of `protected` and `private` by shifting them to `private` and `#private`.

The advantage of this method is that visibility can be enforced by language features. On the other hand, two kinds of private syntax coexist within a single class, meaning a mere difference in notation carries the significant meaning of visibility from the Angular template.

### Approach 2: Replace Information Hiding Within the Component with Separation of Concerns

Another approach, which is my personal preference, is to interpret the template and class as a single cohesive unit forming the component, and choose **not to perform information hiding within the component**. Instead, we avoid having implementation details that need to be hidden from the template live in the component in the first place.

What this change allows is access from the template to the component's own `private` fields. It does not expose `private` fields of nested objects. Taking advantage of this property, we move dependencies, state, and processing that should not be exposed to the template into separate objects such as a Facade, ViewModel, or Store.

```typescript
@Injectable()
class UserListViewModel {
  private readonly http = inject(HttpClient);
  private readonly selectedUserId = signal<string | null>(null);

  readonly users = resource({
    loader: () =>
      firstValueFrom(
        this.http.get<readonly User[]>('/api/users'),
      ),
  });

  readonly selection = this.selectedUserId.asReadonly();

  selectUser(id: string): void {
    this.selectedUserId.set(id);
  }
}

@Component({
  selector: 'app-user-list',
  providers: [UserListViewModel],
  template: `
    @for (user of vm.users.value(); track user.id) {
      <button (click)="vm.selectUser(user.id)">
        {{ user.name }}
      </button>
    }
  `,
})
export class UserListComponent {
  private readonly vm = inject(UserListViewModel);
}
```

What the template sees directly is the component's `vm` field. Beyond that, it can only use the public API of `UserListViewModel` and cannot access `private` members like `http` or `selectedUserId`.

Under this approach, the component class focuses on the responsibility of integrating the template with external objects, delegating implementations that require information hiding to separate objects.

### The Two Approaches

What differs fundamentally between the two proposals is **whether to establish an additional information hiding boundary inside the component**. Depending on whether you think the class and the template have different contexts or share the same context, the semantics of private fields will change.

| | Information Hiding via Field Visibility | Information Hiding via Objects |
| ------- | ------- | ------- |
| Visibility within the component | Split into two levels with `private` and `#private` | All members are exposed to the template |
| Where implementation details live | The same component class | Separate objects like ViewModel, Facade, Store |
| Enforcement mechanism | Language features | Object boundaries |
| Pros | Fewer additional abstractions, complete tooling support | Avoids mixing private syntax |
| Cons | Two kinds of private syntax coexist | Effort of separating responsibilities. Can be over-engineering for small components |

There may be other approaches as well, but semantically, I suspect they will likely be variations of one of these two. Alternatively, exposing everything to the template without overthinking it is not a problem either, if that's what the project decides. What matters is intent and consistency.