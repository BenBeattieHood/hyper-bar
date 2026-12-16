# 77. A view is sent only what changed in its projection

**Decision.** A port's first delivery, and its first after a `resync`, is a `snapshot` of the view's projection.
Every later delivery is a `patch`: the steps that turn the projection the view acknowledged into the current one (`entrypoints/lib/projectionPatch.ts`).
The protocol version is 2, so a view from an older build is refused rather than left ignoring patches.

- **The diff.** `diffProjection` compares the projection last sent on that port with the new one.
  A reference that did not change is skipped at once, records are compared member by member, and a member whose value is `undefined` counts as absent, as it does in JSON.
  An array whose elements line up is compared in place.
  One whose elements were added, removed or moved, and which all have an `id`, is sent as an `items` step that says where each element comes from, so opening a tab sends that tab rather than the list.
  Anything else, including a `Map`, is sent whole.
- **The base.** A port carries one delivery at a time, and the next is sent only once the last is acknowledged, so the projection last sent is always the one the view holds.
- **Applying.** `createHyperModelClient` applies a patch to the projection it holds, copying only the records and arrays on a changed path.
  Everything else keeps its identity, so the view's own identity checks find the unchanged parts without comparing them.
  The client freezes the projection it holds, so a view that changed it would fail where it did so rather than silently disagree with the background.
- **Recovery.** A patch that does not fit the projection the view holds is left unacknowledged, and the client sends `resync`, which makes the next delivery a snapshot.
- **One copy.** The window projection no longer repeats `tabs` and `tabOwnerships`, which it held as well as the projection's top level.
- `tests/e2e/model-delivery.spec.ts` checks that a retitled tab reaches the sidebar in patches, each a small fraction of its snapshot.

**Why.** Every revision sent each open view its whole projection, which grows with every tab and bookmark.
Chrome copies a port message through JSON, so each delivery was serialised by the worker, parsed by the view, and rebuilt in full there.
A tab's title change commits several revisions, because Hyper updates the tab's bookmark and Chrome's history retitles it too, and most of those change nothing a view shows but `revision`.
With 100 tabs, ten title changes sent the sidebar and an open new tab page about 6 MB each.
They now send about 8 KB each, and the extension's pages spend a quarter to a third less time on the main thread.
In the worker, diffing a 200-tab projection costs less than serialising it did.

**Cost.**
- The worker keeps each port's last projection in memory, which it shares with the model except where the projection derives new records.
- A view's projection is frozen, so view code must copy data before changing it.
- A view built before this change cannot talk to the worker until both are reloaded, which a build mismatch already asks the user to do ([decision 52](52-pages-notice-a-worker-from-another-build.md)).
