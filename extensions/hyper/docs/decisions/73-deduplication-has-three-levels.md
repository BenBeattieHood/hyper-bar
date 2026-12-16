# 73. Deduplication has three levels, and autofolders are chosen per space

**Decision.** A `deduplication` preference, set with a three-stop slider in Settings, chooses None, Balanced or Max ([build-spec §13.8](../build-spec/13-opening-reuse-and-deduplication.md)).
Balanced is the behaviour decisions 38 to 46 describe.
None turns off every automatic dedupe and offer, but keeps the things the user asks for: a bookmark or favourite click showing the tab that has the page, and the broom.
Max prevents every copy except one made on purpose with Duplicate or `Alt`-click, each with an undo that lets the copy open after all, and switches to another space's tab at once with an undo.

After a dedupe, the tab kept takes the closed copy's place once the dedupe can no longer be undone, but only within one folder ([build-spec §13.7](../build-spec/13-opening-reuse-and-deduplication.md)).
Timed messages gained a `settle` callback for this, run when a message leaves without its button pressed: it expires, is dismissed or is replaced.

Autofolders are chosen per space ([build-spec §17](../build-spec/17-tabs-tab-folders-and-media.md)).
Each space folder's title metadata may hold the choice; one without it follows the `autofolders` preference, now the choice for new spaces.
Changing that choice first writes the old one into the spaces following it, so no existing space changes.

**Why.** How eager deduplication should be is a matter of taste: some people want two copies of a page now and then, others never want one.
One slider keeps the choice simple, and its middle stop is what Hyper already did.
Every level keeps an undo or a cross, so a wrong guess costs one click.
Moving the kept tab to the copy's place puts the page where the user just looked for it, and waiting for the countdown keeps an undo able to put things back exactly.
Some spaces suit autofolders, such as research, and others suit a hand-made order, such as a project, so one switch for all spaces forced a compromise.
Keeping the choice on the space folder's title travels with the space through sync, duplication and archiving, as its other metadata does.

**Cost.** Max can close a copy opened from another app before it is seen, so the undo is the only way to keep it.
A kept tab that moves only after the countdown can jump while the user is looking at the list.
The move is made in the tab tree, so the browser's tab strip follows only with tab strip sync on.
Search can no longer turn autofolders on or off in one step; its command opens Settings at the menu instead.
