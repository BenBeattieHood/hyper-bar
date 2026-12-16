# 3. Model changes are pure functions

**Decision.** Every change to the model is a pure function in `entrypoints/lib/modelChanges.ts` that takes the model and returns a new one, or the same object when nothing changed.
Handlers in `AutomationController` apply them through `ModelStore.update`; only the controller and driver touch the browser.

**Why.** The rules of the domain (where a saved draft goes, what deleting a folder does to its automations, what undo restores) can then be unit tested without a browser, and the store can skip persisting and projecting when a change returns the same object.

**Cost.** A handler that needs a browser result first does its effect, then applies a change, so a change cannot itself wait on the browser.
