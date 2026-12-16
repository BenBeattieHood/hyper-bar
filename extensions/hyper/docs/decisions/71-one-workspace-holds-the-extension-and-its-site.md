# 71. One workspace holds the extension and its site

**Decision.** The repository is a pnpm workspaces monorepo.
The extension lives in `extensions/hyper`, the website in `apps/site`, and code they share in `packages/*`.
`@hyper/ui` holds presentational components with no extension API or model access, and `@hyper/fake-browser` holds the in-memory extension API ([decision 70](70-the-site-runs-hyper-over-a-fake-browser.md)).
The site imports the extension's background and views through the `hyper-sidebar` package's `demo` exports, never by reaching into its folders.
Every command runs from the root, which forwards to the workspace it names, and `pnpm run check` covers every workspace.

**Why.** The site's demo and the help screens that follow it show Hyper by running Hyper's own code.
In one workspace a change to the extension and the site that shows it land in one commit, and the site's typecheck and build fail as soon as the extension changes a view the demo mounts.
A separate copy of the extension for the site would drift from the extension it shows.

**Cost.** The extension's paths moved one level down, so its tooling, the e2e runner and the index resolve paths from the workspace rather than the root.
The site's Next.js build adds its dependencies to the root lockfile, and their audit findings to every install.
