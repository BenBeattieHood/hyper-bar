# 6. Typing and recording merge into one draft

**Decision.** The user may type while the recorder adds actions, and both land in the one draft.
The editor sends each edit as `draft.setCode` with the code it was made against (`base`) and a sequence number; `rebaseEdit` in `entrypoints/lib/codeMerge.ts` applies it onto whatever the draft holds by then.
Recorded code goes through `placeRecorded`, which puts what the recorder added since its last output at the record point ([13](13-recording-continues-at-the-record-point.md)).
Flowchart edits are code edits too, so they take the same path ([15](15-the-flowchart-is-a-projection-of-the-code.md)).
The draft's `viewEdit` tells the editor which of its edits the model already includes, so it never rolls back keystrokes still in flight.

**Why.** Locking the editor while recording, or letting one source overwrite the other, would lose either the user's typing or their clicks.

**Cost.** The merge relies on the recorder only appending actions or rewriting the last one; a recorder change elsewhere in its output could merge wrongly.
