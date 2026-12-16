# 63. The sidebar reads its state per field, and its actions are made once

**Decision.** Each sidebar makes one view (`createSidebarView` in `sidepanel/lib/sidebarView.ts`) outside React: its view store, its connection to the model and its actions.
`SidebarViewProvider` (`sidepanel/hooks/useSidebarView.tsx`) makes the view once per mounted sidebar, connects it in an effect and hands it down in context.
A component or hook reads one field at a time with `useSidebarState(field)`, which subscribes to that field's atom (`sidebarFieldAtom`), and gets the actions with `useSidebarActions()`.
An action reads the store when it runs, so it never acts on the state of an earlier render, and it keeps its identity for the sidebar's life.
`App.tsx` reads only the fields it lays out or hands to plain helpers; a component that only forwarded a field to a child now has the child read it itself, as `SidebarTopbar`, `SettingsLayer`, `Tabs`, `FavouritesGrid` and `SpacePaginationNav` do.
Plain helpers in `sidepanel/lib/` still take a narrow `browserState: Pick<SidebarApi, ...>`, so they stay testable with a plain object.

**Why.** `useBrowserState` read the whole of `browserStateAtom`, so every revision woke `App.tsx` and re-rendered the whole sidebar, even when only the model revision, a timed message or a tab title had changed.
Its actions were made on every render and closed over that render's state, so an action called from an older closure, such as a timer or a pending promise, could act on a space or a folder that was no longer current.
A view made outside React has none of React's lifetimes to work around: the store and the actions exist before the first render, and only the connection follows the mount.

**Cost.** A field read is one hook per field, so a component that reads many fields lists each one.
Nothing is memoised with `React.memo`, because most leaves still get fresh inline callbacks from `App.tsx`; per-field reads remove the wake-ups that had no cause, not every re-render a real change causes.
`App.tsx` still reads `tabs`, which changes often, so it still re-renders on most tab changes.
