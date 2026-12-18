# @hyper/ui

Presentational React components shared by the Hyper extension and the site's live demos.

The package knows nothing about extension APIs or Hyper's model.
A component that needs an extension resource falls back to the page's origin when there is no `browser` global, so it renders on the site too.
Each file starts with `'use client'`, so Next.js can import it from a server component.

## Exports

- `Favicon`, `FaviconServiceContext` and `FaviconSourceContext`, with the helpers `accessibleFaviconSource`, `faviconAudioStateForTabs` and `faviconLoadingForTabs`.
- `InlineItemTitle`, with `useTitleDoubleClick` and `titleClickIntervalStartsEditing`.

Import `@hyper/ui/styles.css` for their styles.
They read the host's `--ink` and `--surface-strong` theme variables.

## Checks

`pnpm --filter @hyper/ui run check` typechecks the package and runs its tests; the root `pnpm run check` includes it.
