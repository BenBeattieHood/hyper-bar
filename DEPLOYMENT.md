# Production deployment

Every pull request and every push to `main` runs [.github/workflows/release.yml](.github/workflows/release.yml).
Its `check` job installs with `pnpm install --frozen-lockfile`, runs `pnpm run check` for every workspace, packages both Chrome extensions and builds the website.
On `main`, once that job passes, the workflow then:

1. uploads the Hyper and Auto Chrome extension zips as build artifacts,
2. submits the Hyper zip to every fully configured browser store,
3. creates a GitHub Release named `extensions-<run number>-<run attempt>` with both zips attached, and
4. tells Render to deploy the exact merged commit of the website.

The extension's manifest version is `0.1.<GitHub run number>.<run attempt>`, passed to the build as `HYPER_EXTENSION_VERSION` ([manifest.ts](extensions/hyper/entrypoints/lib/manifest.ts)).
Local builds use `0.1.0`.
Store versions must increase, so release through this workflow rather than submitting a build by hand.

## Render

The website is a Render static site:

- Service: `hyper-bar-static`
- Service ID: `srv-dc3pd06q1p3s73bu5n10`
- URL: https://hyper-bar-static.onrender.com
- Branch: `main`
- Build command: `pnpm install --frozen-lockfile && pnpm run build:site`
- Publish directory: `apps/site/out`
- Auto-deploy: off, because GitHub Actions triggers each deploy after the checks pass

The service's deploy hook is the `RENDER_DEPLOY_HOOK_URL` secret in the GitHub `production` environment.

## Local site builds

Run `pnpm run build:site` from the repository root, or `pnpm run build` from `apps/site`.
Both write the deployable static files to `apps/site/out`, whose entry points are `index.html` and `demo/index.html`.

## Browser stores

Create the first version of the extension in each store's developer dashboard by hand.
The workflow updates an existing listing; it does not create one or fill in its store metadata.
[CHROME_WEB_STORE_PRIVACY.md](extensions/hyper/CHROME_WEB_STORE_PRIVACY.md) holds the permission justifications the store asks for.

Add each store's IDs to the GitHub `production` environment as variables and its credentials as secrets.
You can configure Chrome, Edge or both.
A store with only some of its values set fails the release, and with no store configured the workflow keeps the zip artifact without submitting it.

### Microsoft Edge Add-ons

Variables:

- `EDGE_PRODUCT_ID`

Secrets:

- `EDGE_CLIENT_ID`
- `EDGE_API_KEY`

### Chrome Web Store (API v2)

Variables:

- `CHROME_EXTENSION_ID`
- `CHROME_PUBLISHER_ID`

Secrets:

- `CHROME_SERVICE_ACCOUNT_CLIENT_EMAIL`
- `CHROME_SERVICE_ACCOUNT_PRIVATE_KEY`

Paste a multiline service-account private key exactly as exported.
GitHub Actions environment secrets keep its line breaks.

## GitHub setup

1. Open the repository's **Settings > Environments** page.
2. Create an environment named `production`.
   Add required reviewers to it if every release should wait for an approval.
3. Add the Render secret and the variables and secrets for each browser store you publish to.
4. Merge to `main`.
