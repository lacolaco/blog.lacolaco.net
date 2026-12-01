---
title: 'Angular v22.1: Namespacing CSS Variables'
slug: 'angular-css-var-namespacing'
icon: ''
created_time: '2026-08-04T02:25:00.000Z'
last_edited_time: '2026-08-04T02:25:00.000Z'
tags:
  - 'CSS'
published: true
locale: 'en'
canonical_url: 'https://zenn.dev/lacolaco/articles/angular-css-var-namespacing'
channels:
  - 'Angular'
  - 'Code'
notion_url: 'https://app.notion.com/p/Angular-v22-1-CSS-3b13521b014a80219d1ce585fc92df77'
features:
  katex: false
  mermaid: false
  tweet: false
auto_translated_from: '68e644eb11f63ba1d4e5aeabc743a7a92c097e433d04bb6ea9b3e35c3257951b'
---

https://github.com/angular/angular/pull/68846

A new feature for namespacing CSS variables was added in Angular v22.1. In this post, I'll introduce how to use it.

## Namespaced CSS Variables

**Namespacing CSS variables** isolates CSS variables declared within an Angular application's component CSS into a namespace so they don't collide with variables from other applications or libraries. For example, common CSS variable names like `--primary-color` often conflict with third-party UI libraries when used in an application. To avoid this issue, it has been common practice to manually add specific prefixes to variable names, but this new feature automates that process.

Namespacing CSS variables is an opt-in feature, so existing behavior won't change unless you enable it. To enable it, add the `provideCssVarNamespacing` provider to your application config.

```typescript
import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideCssVarNamespacing } from '@angular/platform-browser'; // ADD

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideCssVarNamespacing(), // ADD
  ]
};

```

By default, it namespaces using the application's `APP_ID`. For component CSS like the following, a `--ng_` prefix is automatically inserted, as shown in the screenshot.

```typescript
@Component({
  selector: 'app-root',
  template: `<p>Component Scope Text</p>`,
  styles: `
    :host {
      --text-color: blue;
    }

    p {
      color: var(--text-color);
    }
  `,
})
export class App {}

```

![image](/images/angular-css-var-namespacing/CleanShot_2026-08-04_at_07.45.572x.875f648658105d02.png)

You can also namespace using an arbitrary string by passing an argument to the `provideCssVarNamespacing` function.

```typescript
export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideCssVarNamespacing('app'),
  ]
};
```

![image](/images/angular-css-var-namespacing/CleanShot_2026-08-04_at_07.48.302x.278a376db158f1b1.png)

## Using Global CSS Variables

Once this namespacing is enabled, it might seem like you can neither use global CSS variables inside component CSS nor change their values, but a mechanism is properly provided for that.

For instance, suppose a `--text-color` variable is also declared in global CSS. If you do nothing, what gets applied to the p tag inside the component is the namespaced variable, so it remains unaffected by the global CSS and the color doesn't change.

```css
/* styles.css */

:root {
  --text-color: red;
}

p {
  color: var(--text-color);
}
```

![image](/images/angular-css-var-namespacing/CleanShot_2026-08-04_at_07.52.432x.32b37803f08da4eb.png)

When you want to reference the global `--text-color` variable from inside a component, you can explicitly opt out of namespacing by using the dedicated `--global` prefix. When this prefix is present, namespacing is skipped, and whatever remains after stripping the `--global` prefix is what actually gets applied. Of course, you can not only reference it, but also overwrite its value.

```typescript
@Component({
  selector: 'app-root',
  template: `
  <p>Component Scope Text</p> 
  <p data-global>Component Scope Text (global)</p>
  `,
  styles: `
    :host {
      --text-color: blue;
      --global--text-color: green; 
    }

    p {
      color: var(--text-color);
    }

    p[data-global] {
      color: var(--global--text-color);
    }
  `,
})
export class App {}
```

![image](/images/angular-css-var-namespacing/CleanShot_2026-08-04_at_07.58.392x.98219dd25053b751.png)

## Caveats

By enabling namespacing, if CSS variables are used in something like a design system built outside the application, you can pull them in and use them, and it's guaranteed that using CSS variables inside the application won't break the design system. I think it's a feature you'll generally want to enable in projects that make heavy use of CSS variables.

However, there are a few caveats. As of v22.1.0, CSS variable namespace injection only applies to component CSS. In other words, values passed to style attributes in template HTML are not covered.

```html
<!-- Reference the global --text-color -->
<p [style.color]="'var(--text-color)'"> 
```

If you want to use namespaced CSS variables within template HTML, you need to resolve them on the TypeScript side using the `CssVarNamespacer` service. By binding the return value resolved with `CssVarNamespacer`'s `namespace` method as shown below, you can apply namespacing to dynamic styling as well.

```typescript
import { CssVarNamespacer } from '@angular/platform-browser';

@Component({
  selector: 'app-root',
  template: `
    <p [style.color]="'var(' + textColor + ')'">Component Scope Text (inline)</p>
  `,
  styles: `
    :host {
      --text-color: blue;
    }
  `,
})
export class App {
  // namespaced `--text-color` 
  textColor = inject(CssVarNamespacer).namespace('--text-color'); 
}

```

Another caveat that is easy to misunderstand is that this namespacing is an **application-level isolation**, **not a component-level one**. It exists as a separate mechanism from View Encapsulation, which scopes component CSS, and variables continue to propagate across components following the parent-child relationships in the DOM tree as before. In fact, being able to inject CSS variables across component boundaries like that is by design rather than a flaw, but it's worth being careful not to confuse it with how namespacing behaves.

## Conclusion

CSS variable namespacing in Angular v22.1 is a practical improvement that automatically prevents variable collisions in component CSS while replacing manual operational workarounds in existing code (such as adding prefixes yourself). You can adopt it simply by adding `provideCssVarNamespacing()`, and you can also specify a custom prefix if needed.

Additionally, the `--global` prefix provides an explicit escape hatch for cases where you want to reference or overwrite global variables. On the other hand, at present it is not automatically applied to inline styles in templates. For use cases going through template HTML, you will need to resolve them using `CssVarNamespacer`.

The more a project leverages CSS variables, the greater the benefit, so I think it's well worth opting in and giving it a try.