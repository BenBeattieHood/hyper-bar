# Hyper website and live demo

The site is a statically exported Next.js application in `apps/site`.

## The landing page

`app/HomePage.tsx` is the landing page and `app/site-theme.css` holds its styles, fonts and light and dark palettes.
The theme toggle stores its choice in `localStorage`, and `app/siteTheme.ts` puts an inline script in `app/page.tsx` that applies it before the first paint.
The page's `color-scheme` follows the theme, and the embedded demo inherits it, so its `prefers-color-scheme` switches with the toggle without reloading.
The Help links open an on-page search popup that searches Hyper's real help topics with the extension's own help search, and links each answer to its page under `/help`.
Help pages show shortcut labels from the extension's key settings for the visitor's platform.
The feature panels use Hyper's production sidebar embedded with only the pieces relevant to each topic.
Each preview connects over a fresh port to the same fake-browser model as `/demo`, so actions in either view update the other.

## The live demo

`/demo` runs the real Hyper extension inside a pretend browser window.
Nothing in it is a copy or a redesign of Hyper:

- `app/demo/demo.worker.ts` starts Hyper's real background model in a Web Worker, as the extension's service worker would.
  It runs over `@hyper/fake-browser`, an in-memory implementation of the browser extension APIs Hyper uses.
- `app/demo/DemoClient.tsx` connects the page to that worker and mounts Hyper's production sidebar from `hyper-sidebar/demo/sidebar`.
- `app/demo/FakeBrowser.tsx` and `app/demo/AddressBar.tsx` draw the browser window around it: the tab strip, tab groups, toolbar, address bar and site information popup.
  They read the fake browser's state and act through it, so the sidebar and the window always agree.
- `app/demo/web/` draws each tab's page: a lookalike of the site at its address, from `catalogue.ts`, with one component per kind of site in `web/sites/`.
  Links, forms, the address bar, back, forward and reload all go through the fake browser, so Hyper sees each navigation.
  A new tab shows Hyper's real new tab page in an iframe, from the `/demo/newtab` route, which connects over its own port.
- The YouTube Music page plays `public/media/demo-track.mp3` in an `<audio>` element and connects to the fake browser as a content script, so Hyper's Now Playing finds it paused and can play it.
  Its focused player shows Hyper's logo, “Hold me like this,” and the current year, with a red animated waveform while the track plays; the surrounding page follows the browser's light or dark theme.
  Previous and next restart this single generated stand-in track. To use another song, replace the file and the labels in `SONG` in `app/demo/web/sites/YouTubeMusic.tsx`.

The demo profile, with its spaces, tabs and bookmarks, lives in `extensions/hyper/demo/profile.ts`.
See [decision 70](../../extensions/hyper/docs/decisions/70-the-site-runs-hyper-over-a-fake-browser.md) for why the demo runs the real background rather than a mock.

The demo never touches the visitor's real browser data.
Everything lives in memory and resets on reload.

### Help pages

`/help` and `/help/<topic>/` show Hyper's help, drawn by the extension's own help page from its topic catalogue (`hyper-sidebar/help` and `hyper-sidebar/help/topics`).
`/help/<topic>/#<section>` opens a topic at a section and highlights it.
Each page embeds `/help/embed`, which runs the sidebar over its own fake browser, so a reader can try the feature.
In the demo, a tab at Hyper's help address shows these pages, and their embeds connect to the demo's fake browser, so they show the visitor's demo spaces.
See [§28](../../extensions/hyper/docs/build-spec/28-help-pages.md) for how help works.

### Tour

A welcome overlay blurs the live demo until a visitor chooses **Start**. The button then runs a guided tour, built on [driver.js](https://driverjs.com/), through Hyper's features.
It runs inside `/demo`, from `app/demo/tour/`: `tourStops.ts` lists the stops in order, and `useDemoTour.ts` runs them.
Each stop highlights part of the window and shows its feature off by driving the real sidebar, much as a visitor would: it picks tabs, archives a space, types a search or opens settings.
Leaving a stop puts back what it changed.
A stop that switches spaces also brings back the tab the demo showed when the tour started, and when each tab was last used, which orders the recent tabs on the bar; it sets that through the fake browser's `stage.setLastAccessed`, since no visitor could.
A stop the demo cannot show at its size, such as the new tab page on a phone, is skipped.

The welcome overlay's **Start** button and the "Take the tour" button above the demo start the tour through `app/useDemoTourLauncher.ts`, which talks to the demo's frame with the messages in `app/demo/tour/tourMessages.ts`.
The overlay closes as the tour starts, leaving the demo ready to explore when the tour ends. `/demo?tour` skips the overlay and starts the tour on load.

### Window frame

The frame imitates the visitor's browser and operating system: Chrome on macOS, and Edge on Windows 11.
Other platforms get a generic frame with caption buttons.
`?platform=mac`, `?platform=windows` or `?platform=other` previews another frame, and `?theme=light` or `?theme=dark` another browser theme.

### Page colour schemes

Each page draws the colour schemes its real site offers, which `pageColorScheme` in `app/demo/web/catalogue.ts` records per kind of site, or per host where one kind draws several sites.
A site with a dark mode, such as GitHub, YouTube or Wikipedia, shows it while the browser theme is dark; a light-only site, such as Lonely Planet, stays light, as it would in a real dark browser.
The page's scroll container carries `data-color-scheme`, so a site's dark rules read `[data-color-scheme='dark'] .site-<name>`.

## Running

From the workspace root:

```sh
pnpm run dev:site
pnpm run build:site
```
