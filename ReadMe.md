*Copyright &copy; 2026 Gage Sorrell.  Released under the [MIT license](./License.md).*

# `@sorrell/eslint-plugin`

The [ESLint](https://eslint.org/) plugin used by [`@sorrell/eslint-config`](https://github.com/GageSorrell/EslintConfig),
[`SorrellWm`](https://github.com/GageSorrell/SorrellWm), *et al.*

It provides these rules:

* [`jsdoc-file-name`](#jsdoc-file-name)
* [`jsdoc-module-name-package`](#jsdoc-module-name-package)
* [`jsdoc-package-license`](#jsdoc-package-license)
* [`module-export-description`](#module-export-description)
* [`react-displayname`](#react-displayname)

## Installation

```sh
npm install --save-dev @sorrell/eslint-plugin eslint
```

`eslint` (`^10.0.0`) is a peer dependency, and Node.js `^20.19.0 || ^22.13.0 || >=24`
is required, the same as ESLint 10 itself.  The plugin is published as an ES module.

> [!NOTE]
> Version 2 drops support for ESLint 9.  Use `@sorrell/eslint-plugin@1` with ESLint 9.

## Usage

Register the plugin under the `@sorrell` namespace in your flat config and turn
the rules on.  None are enabled by default, so nothing happens until you opt in.

```js
import { defineConfig } from "eslint/config";
import Sorrell from "@sorrell/eslint-plugin";

export default defineConfig([
    {
        files: [ "**/*.{js,ts,tsx}" ],
        plugins:
        {
            "@sorrell": Sorrell
        },
        rules:
        {
            "@sorrell/jsdoc-file-name": "error",
            "@sorrell/jsdoc-module-name-package": "error",
            "@sorrell/jsdoc-package-license": "error",
            "@sorrell/module-export-description": "error",
            "@sorrell/react-displayname": "error"
        }
    }
]);
```

### TypeScript

Every rule works on TypeScript and TSX once the file is parsed by
[`typescript-eslint`](https://typescript-eslint.io/)'s parser; none needs type
information.  The plugin itself does not depend on `typescript`.

TypeScript 7 has no JavaScript API yet, and `typescript-eslint` still requires
`typescript` below 6.1.  To use TypeScript 7 as your compiler alongside
`typescript-eslint`, install both, aliased as the
[TypeScript 7 announcement](https://devblogs.microsoft.com/typescript/announcing-typescript-7-0/)
recommends:

```json
{
    "devDependencies":
    {
        "@typescript/native": "npm:typescript@^7.1.2",
        "typescript": "npm:@typescript/typescript6@^6.0.2"
    }
}
```

`tsc` then runs TypeScript 7, while `typescript-eslint` imports TypeScript 6's API.

Install `@typescript-eslint/parser` and add `TypeScriptConfig` to the array
passed to `defineConfig` in the example above.

```js
import TypeScriptParser from "@typescript-eslint/parser";

const TypeScriptConfig = {
    files: [ "**/*.{ts,tsx}" ],
    languageOptions:
    {
        parser: TypeScriptParser
    }
};
```

## `jsdoc-file-name`

Ensures that, when a module documents itself with a JSDoc `@file` tag, the tag's
value matches the name of the file that contains it.

A module with no `@file` tag is left alone &mdash; the rule only checks the tag
when it is present.

The rule is **fixable**: running ESLint with `--fix` rewrites the tag's value to
the correct file name.

### Examples

Given a file named `Widget.ts`:

```ts
/* Incorrect — the tag value does not match the file name. */
/**
 * @file Gadget.ts
 */

/* Correct. */
/**
 * @file Widget.ts
 */
```

## `jsdoc-module-name-package`

Ensures that, when a module documents itself with a JSDoc `@module` tag, the
tag's value either equals the `"name"` of the nearest `package.json` or begins
with that name followed by `/` (a sub-path within the package).

A module with no `@module` tag &mdash; or one that resolves to no named
`package.json` &mdash; is left alone.

This rule is not fixable: the intended sub-path cannot be inferred, so mismatches
are reported for the author to correct.

### Examples

For a file in the package named `@sorrell/eslint-plugin`:

```ts
/* Incorrect — does not begin with the package name. */
/**
 * @module @sorrell/other/Rules/Widget
 */

/* Correct — exactly the package name. */
/**
 * @module @sorrell/eslint-plugin
 */

/* Correct — a sub-path within the package. */
/**
 * @module @sorrell/eslint-plugin/Rules/Widget
 */
```

## `jsdoc-package-license`

Ensures that, when a module documents itself with a JSDoc `@license` tag, the
tag's value matches the `"license"` field of the nearest `package.json`.

A module with no `@license` tag &mdash; or one whose nearest `package.json` has
no `"license"` field &mdash; is left alone.  The tag is only checked when it
appears in the file-overview comment at the very top of the file (nothing but
whitespace preceding it); a `@license` tag anywhere else is ignored.

> [!NOTE]
> This rule does not require a `@license` tag to be present in the first
> place &mdash; `@sorrell/eslint-plugin` has nothing for that, because
> `eslint-plugin-jsdoc` already does, via its
> [`require-tags`](https://github.com/gajus/eslint-plugin-jsdoc/blob/main/docs/rules/require-tags.md)
> rule:
>
> ```js
> "jsdoc/require-tags": [ "error", { tags: [ "license" ] } ]
> ```

This rule is not fixable: with `aliases` or `overrides` configured, more than
one tag value can be correct, so the intended one cannot be inferred.
Mismatches are reported for the author to correct.

### Options

This rule takes an optional options object:

```ts
{
    aliases?: Record<string, Array<string>>;
    overrides?: Record<string, Array<string>>;
}
```

* **`aliases`** &mdash; maps an npm-recognized `"license"` value to the array
  of `@license` tag values that may spell it.  When a `package.json`'s
  `"license"` has an entry here, **only** the listed aliases are accepted for
  it &mdash; the literal `"license"` value itself is no longer accepted,
  unless it is included in the array.  A `"license"` value with no entry here
  must be matched literally, letter for letter.
* **`overrides`** &mdash; maps a license specifier (which need not be an
  npm-recognized value, nor one used in `aliases`) to an array of globs, each
  relative to the package's root directory.  A file matching any of a given
  specifier's globs must use that specifier's `@license` tag exactly,
  regardless of what the package's own `"license"` field says.

### Examples

For a package whose `package.json` has `"license": "MIT"`:

```ts
/* Incorrect — does not match the package's license. */
/**
 * @license Apache-2.0
 */

/* Correct. */
/**
 * @license MIT
 */
```

With `{ aliases: { MIT: [ "The MIT License" ] } }`:

```ts
/* Incorrect — an alias is configured, so the literal value is no longer accepted. */
/**
 * @license MIT
 */

/* Correct. */
/**
 * @license The MIT License
 */
```

With `{ overrides: { "Apache-2.0": [ "Vendor/**" ] } }`, for a file at
`Vendor/Widget.ts`:

```ts
/* Incorrect — this file is covered by the override, so the package's own MIT license does not apply. */
/**
 * @license MIT
 */

/* Correct. */
/**
 * @license Apache-2.0
 */
```

## `module-export-description`

Ensures that, when a module exports exactly one variable or function, that
export's own JSDoc/TSDoc description matches the module's file-overview
description.  The rule fires only when all three of these hold:

* the module has a JSDoc/TSDoc comment at the very top of the file (nothing
  but whitespace precedes it);
* the module exports exactly one variable or function &mdash; it may also
  export any number of `type` aliases and `interface`s, which do not count;
* the two comments' descriptions &mdash; each comment's trimmed text up to
  (but not including) the first line that is itself a block tag, such as
  `@category`, `@example`, or `@since` &mdash; are not identical.

A module is left alone when it has no top-of-file comment, when it exports
zero or more than one variable or function, or when its sole export is
something else entirely, such as a `class`.  When the export has no doc
comment of its own, its description is treated as empty, so it is reported
unless the module's own description is empty too.  A single comment that
serves as both the file overview and the export's own doc &mdash; because
nothing separates them &mdash; trivially matches itself and is never reported.

This rule is not fixable: which description is the correct one cannot be
inferred, so mismatches are reported for the author to reconcile.

### Examples

```ts
/* Incorrect — the descriptions disagree. */
/**
 * Formats a widget.
 */

/**
 * Prints a widget to the console.
 */
export const FormatWidget = () => { /* ... */ };

/* Correct — the descriptions agree; their tags may still differ. */
/**
 * Formats a widget.
 *
 * @module Widget
 */

/**
 * Formats a widget.
 *
 * @since 1.0.0
 */
export const FormatWidget = () => { /* ... */ };
```

## `react-displayname`

Requires a React functional component to set its `displayName` property via a
module-level `Widget.displayName = ...;` statement.

### What counts as a component

A declaration is treated as a likely component when its name is PascalCase
(starts with an uppercase letter) **and** it is one of:

* a top-level `function` declaration whose body returns JSX from at least one
  code path;
* a top-level `const` bound to an arrow function or function expression whose
  body returns JSX from at least one code path;
* either of the above wrapped in `forwardRef` and/or `memo` (bare or
  `React.`-qualified, and nestable, e.g. `memo(forwardRef(...))`).

`export` and `export default` are unwrapped first, so exported components are
recognized the same as unexported ones.  A `let`- or `var`-bound function, a
lowercase-named function, and a function that never returns JSX are all left
alone, whether or not they set a `displayName`.

### Options

This rule takes an optional options object:

```ts
{
    "follows-immediately"?: boolean; // default: true
    matchExact?: boolean;            // default: false
}
```

* **`matchExact`** &mdash; when `true`, the `displayName` value must be a
  string literal identical to the component's name (an `as const` assertion
  on that literal is also accepted).  When `false` (the default), any
  `displayName` assignment satisfies the rule, regardless of its value.
* **`follows-immediately`** &mdash; when `true` (the default), the
  `displayName` assignment must be the statement that immediately follows the
  component's definition at the module's top level (blank lines and comments
  do not count as statements in between).  When `false`, the assignment may
  appear anywhere at the module's top level.

### Examples

With the default options:

```tsx
/* Incorrect — no displayName assignment at all. */
function Widget() {
    return <div />;
}

/* Correct. */
function Widget() {
    return <div />;
}
Widget.displayName = "Widget";
```

With `{ "follows-immediately": false }`:

```tsx
/* Correct — the assignment need not be adjacent. */
function Widget() {
    return <div />;
}
const Styles = makeStyles();
Widget.displayName = "Widget";
```

With `{ matchExact: true }`:

```tsx
/* Incorrect — the value does not match the component's name. */
Widget.displayName = "NotWidget";

/* Correct. */
Widget.displayName = "Widget";

/* Also correct — `as const` is allowed, not required. */
Widget.displayName = "Widget" as const;
```

## Development

```sh
npm install
npm run build      # Compile ./Source to ./Distribution with TypeScript 7.
npm run typecheck  # Type-check ./Source and ./Test.
npm test           # Run the rule tests with Vitest.
```

This repository uses the same TypeScript 6/7 side-by-side setup described
under [TypeScript](#typescript): `tsc` is TypeScript 7, and the `typescript`
package is TypeScript 6, which `@typescript-eslint/parser` needs for the tests
that parse TypeScript and JSX.

`npm pack` and `npm publish` rebuild `./Distribution` first, and only
`./Distribution` is published.  Its source maps embed the original TypeScript.
