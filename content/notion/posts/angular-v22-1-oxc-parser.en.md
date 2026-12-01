---
title: 'Adoption of oxc-parser in Angular v22.1'
slug: 'angular-v22-1-oxc-parser'
icon: ''
created_time: '2026-07-30T03:57:00.000Z'
last_edited_time: '2026-08-02T01:15:00.000Z'
tags:
  - 'Angular CLI'
  - 'oxc'
published: true
locale: 'en'
canonical_url: 'https://zenn.dev/lacolaco/articles/angular-v22-1-oxc-parser'
channels:
  - 'Angular'
  - 'Code'
notion_url: 'https://app.notion.com/p/Angular-v22-1-oxc-parser-3ad3521b014a8112a97de82bb32e5d55'
features:
  katex: false
  mermaid: false
  tweet: false
auto_translated_from: 'c7855bf3bd043d567b182b1e77d08278b6b84021602b54add854b5a2881d9800'
---

In Angular CLI v22.1.0, part of the `@angular/build` build pipeline was migrated from Babel to oxc-parser + magic-string.

https://github.com/angular/angular-cli/commit/10dc30f9c680f46f65b5beb030f2a75c422a3e71

https://github.com/angular/angular-cli/commit/917393a4cd85172574b155f727da5c1eae196fb1

This change only targets the angular/angular-cli repository; oxc is not included in angular/angular's dependencies. ngtsc and `@angular/compiler` remain in TypeScript. The migration is strictly limited to the JS-to-JS transformation step that occurs prior to passing code to esbuild.

## The Role of oxc-parser

oxc is a JavaScript toolchain written in Rust, and **oxc-parser** is a package that allows its parser component to be used from Node.js via NAPI. It obtains an AST via `parseSync(filename, code, options)` and traverses it using a `Visitor`.

After oxc-parser converts the post-compilation JS into an AST, code rewrites for optimization are handled by a separate library called **magic-string**. oxc also has a Rust-based transformer (the `oxc-transform` package), but it isn't currently being used here.

```typescript
import { MagicString } from 'magic-string';
import { Visitor, parseSync } from 'oxc-parser';
```

## Changes in @angular/build

In this change, part of Angular CLI's build-time optimization process switched from a Babel plugin-based mechanism to a custom mechanism powered by oxc-parser + magic-string. The goal is to eliminate the Babel dependency and shorten build times.

With the Babel plugin-based mechanism, the original code is parsed into an AST, the AST is modified, and then the entire code is regenerated from the AST at the end. In contrast, the new mechanism does not modify the AST parsed by oxc-parser; instead, it uses string manipulation via magic-string to rewrite only the specific ranges in the original code that require changes. The idea is to reduce build times by using the faster oxc-parser in cases where Babel isn't necessary.

### Before the Migration: AST Modification via Babel Plugins

Before the migration, `javascript-transformer-worker.ts` was structured to push code coverage instrumentation, the Angular Linker, and four optimization plugins all into the `plugins` array, and then call `transformAsync`.

```typescript
if (options.advancedOptimizations) {
  const { adjustStaticMembers, adjustTypeScriptEnums, elideAngularMetadata, markTopLevelPure } =
    await import('../babel/plugins');

  const sideEffectFree = options.sideEffects === false;
  const safeAngularPackage =
    sideEffectFree && /[\\/]node_modules[\\/]@angular[\\/]/.test(filename);

  plugins.push(
    [markTopLevelPure, { topLevelSafeMode: !safeAngularPackage }],
    elideAngularMetadata,
    adjustTypeScriptEnums,
    [adjustStaticMembers, { wrapDecorators: sideEffectFree }],
  );
}

// ...

const result = await transformAsync(data, {
  filename,
  inputSourceMap: (useInputSourcemap ? undefined : false) as undefined,
  sourceMaps: useInputSourcemap ? 'inline' : false,
  compact: false,
  configFile: false,
  babelrc: false,
  browserslistConfigFile: false,
  plugins,
});
```

The four optimization plugins performed the following tasks, all of which are markings for tree shaking:

- `markTopLevelPure`: Adds `/*#__PURE__*/` to top-level function calls and constructor calls
- `elideAngularMetadata`: Removes calls like `ɵsetClassMetadata`
- `adjustTypeScriptEnums`: Wraps enums emitted by TypeScript in pure IIFEs
- `adjustStaticMembers`: Wraps static members like `ɵcmp` and `ɵfac` in pure IIFEs

### After the Migration: String Modification via magic-string

The four plugins were consolidated into `transform()` in `oxc-transform.ts`. While traversing the parsed AST, all modifications are batched into a single `MagicString`.

```typescript
export function transform(filename: string, code: string, options: OxcTransformOptions) {
  const { program } = parseSync(filename, code, { range: true });
  const s = new MagicString(code);
  // ...
```

Removal of Angular metadata is implemented as follows:

```typescript
if (calleeName && angularMetadataFunctions.has(calleeName)) {
  const parentFunc = functionStack[functionStack.length - 1];
  if (
    parentFunc &&
    (parentFunc.type === 'FunctionExpression' ||
      parentFunc.type === 'ArrowFunctionExpression')
  ) {
    s.overwrite(node.start, node.end, 'void 0');
    markEdited(node.start, node.end);

    return;
  }
}
```

`angularMetadataFunctions` contains three functions: `ɵsetClassMetadata`, `ɵsetClassMetadataAsync`, and `ɵsetClassDebugInfo`. It overwrites the range of the corresponding call expression with `void 0`. For insertions like pure annotations, it uses `appendLeft` and `appendRight`.

```typescript
s.appendLeft(decl.id.end, ' = /*#__PURE__*/ ');
```

### The Babel Bypass Path

`javascript-transformer-worker.ts`, which processes the post-build JS, has been split into two phases:

```typescript
let code = data;

// If Babel is needed, run it first
if (babelPlugins.length > 0) {
  const result = await transformAsync(code, { /* ... */ plugins: babelPlugins });
  code = result?.code ?? code;
}

// Run advanced optimizations using our fast oxc-transform
if (options.advancedOptimizations) {
  const { transform } = await import('../babel/plugins/oxc-transform.js');
  const sideEffectFree = options.sideEffects === false;
  const safeAngularPackage =
    sideEffectFree && /[\\/]node_modules[\\/]@angular[\\/]/.test(filename);
  const topLevelSafeMode = !safeAngularPackage;

  const result = transform(filename, code, {
    sourcemap: useInputSourcemap,
    sideEffects: options.sideEffects,
    jit: options.jit,
    topLevelSafeMode,
  });
  code = result.code;
  // ...
}
```

Now, only two things can potentially be pushed into `babelPlugins`: coverage instrumentation and the Angular Linker. When neither is needed, execution never reaches `transformAsync`, and the dynamic import of `@babel/core` doesn't occur either. The Linker is only required for files containing `ɵɵngDeclare`—that is, partially compiled libraries.

That covers the introduction of oxc-parser in build-time optimizations; similarly, i18n inlining can now also bypass Babel.

## Outlook for the Future

While bypass paths that avoid calling Babel were created for some processes, `@babel/core` still remains in the dependencies for v22.1.0. There are two paths where Babel runs at runtime:

One is code coverage instrumentation. Because `istanbul-lib-instrument`'s `programVisitor` is only available in the form of a Babel plugin, Babel is executed when `codeCoverage: true` is specified with the `karma` builder. This path will disappear through the migration to the Vitest-based `@angular/build:unit-test` builder.

The other is the Angular Linker, which uses `@angular/compiler-cli/linker/babel` as is. [PR #33625](https://github.com/angular/angular-cli/pull/33625), which migrates the Angular Linker to oxc, is still open as of this writing and was not included in v22.1. Once this is merged as well, all paths that invoke Babel in modern Angular projects will be gone. Completely eliminating the dependency is still a ways off, but the benefits of faster builds should be felt right away.

Also, for now, oxc-parser is only used for post-JS compilation processing, and there are no changes in the areas responsible for compiling TypeScript code or template HTML. Since there isn't any primary information from the official team either, be careful not to misunderstand the scope.