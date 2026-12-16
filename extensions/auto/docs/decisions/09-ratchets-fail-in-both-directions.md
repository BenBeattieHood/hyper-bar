# 9. Ratchets fail in both directions

**Decision.** `tests/unit/architecture.test.ts` counts direct browser domain calls and listeners in view files, and the lines of `background.ts`, `sidepanel/App.tsx` and `sidepanel/hooks/useModel.ts`, against banked budgets.
A count above its budget fails, and so does a count below it.

**Why.** Those files carry no unit tests, so growth there is where risk compounds.
Failing on improvement forces the budget to follow progress down, so ground that is won cannot be quietly lost again.

**Cost.** Any change that moves a counted line or call into or out of a budgeted file has to edit its budget too, even when the change is an improvement.
