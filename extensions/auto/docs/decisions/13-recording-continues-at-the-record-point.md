# 13. Recording continues at the record point

**Decision.** Recorded steps go where the user put the cursor, not at the end of the code.
The draft's `recordAt` is the record point: the editor's cursor line, moved there by `draft.setRecordPoint`.
`placeRecorded` in `entrypoints/lib/codeMerge.ts` inserts what the recorder added after that line, or fills it when it is blank, and `statementEnd` moves a point inside a multi-line statement to its last line.
Each recording session loads the recorder with an empty test only, so the recorder's output holds just this session's actions, and `placeRecorded` compares it with its previous output to find what changed.
The editor marks the point with a 6px view zone between lines, or a tint on the blank line it fills (`markRecordPoint` in `CodeEditor.tsx`).
Recording starts only once the page shows the recorder's overlay (`waitForRecorderInPage` in `playwrightDriver.ts`).

**Why.** Users record into the middle of an automation, such as inside a loop over an input file's rows.
Loading the recorder with the user's code made it echo older versions that dropped actions, and it cannot parse code it did not write.
The page learns that it records only after `show` returns, so a click before the overlay appears is lost.

**Cost.** The merge relies on the recorder only appending actions or rewriting its last one.
Moving the cursor while recording moves the point, which can surprise a user who clicks into the code to read it.
