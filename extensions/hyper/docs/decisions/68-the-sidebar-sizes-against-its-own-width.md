# 68. The sidebar sizes against its own width

**Decision.** The whole sidebar renders inside `SidebarRoot` in [useSidebarRoot.tsx](../../entrypoints/sidepanel/hooks/useSidebarRoot.tsx), a `hyper-sidebar` query container.
Every width rule in the sidebar's stylesheets is an `@container hyper-sidebar` query rather than an `@media` query, and widths that filled the viewport use `100cqw` rather than `100vw`.
The hooks that mirror those breakpoints read `useSidebarWidth()`, the container's measured width, rather than `matchMedia`.
The context menu and bookmark menus portal into the root, so they size against it too.

**Why.** In the side panel and the in-page frame the sidebar owns its page, so the viewport and the sidebar are the same width.
A page that embeds the sidebar, such as the site's live demos, is wider, and media queries would lay the sidebar out for that page rather than for the column it sits in.
Sizing against the container keeps one set of breakpoints for every host.
Outside a container `cqw` falls back to the viewport, so stylesheets shared with the new tab page, such as Search's, behave as before there.
The container wraps the editor, prompts and menus that render beside `.app-shell`, because a query only sees its ancestors.

**Cost.** A new width rule must be a container query, and a hook that mirrors one must read `useSidebarWidth()`; an `@media` width query would match the page instead.
The width is measured with a `ResizeObserver`, so the hooks see a resize a frame after the stylesheets do.
