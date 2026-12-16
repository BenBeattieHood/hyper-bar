# 64. Another window's Now Playing is named by role

**Decision.** A window with no media of its own shows another window's Now Playing, and a view controls it through one intent, `controlRemoteNowPlaying`, that names it by role rather than by tab.
The worker picks that media (`remoteNowPlaying` in `mediaState.ts`): a normal window's own Now Playing, preferring media still playing, then the most recently used.
A view receives only its face (`RemoteNowPlayingFace`): title, icon, site origin, audible, muted and playback state, never the tab's ID, page URL or window.
At admission, `remoteNowPlaying.ts` resolves the tab from the committed revision, then extends the command's fence with that tab and window.
Switching to it brings its window forward in the media tab's space and records one return in the media signals: the media tab and the tab the user switched from.
The media's window offers that return as its Back, by the tab's title only, and it lapses once the media tab leaves the front or either tab closes.
Page Search may focus and control another window's media, under the generic name "In another window", but may not take the return.
The behaviour is in [build-spec §17.3](../build-spec/17-tabs-tab-folders-and-media.md); the intent is in [model §5](../model/05-controller-inputs.md).

**Why.** Music is usually left playing in a window the user is not in, which is exactly where the footer used to have nothing to offer.
A view must not learn another window's tabs ([model §4](../model/04-store-and-transport.md)), so the media is named by role, as remote space presence already is, and the worker, which holds every window, decides which tab that role means.
Resolving at admission rather than in the view means the tab acted on is the one the revision named when the user chose, not one a stale projection remembered.
The return has to live in the worker because it spans two windows, and each window's sidebar knows only its own tabs.

**Cost.** Only one other window's media is shown, so music in a third window is reached through its tab result or that window's own footer.
Another window's media cannot be dragged from Now Playing, since the view has no tab to drag.
A return recorded just as the media tab loses the front can be cleared at once, which leaves only the window's own Back.
