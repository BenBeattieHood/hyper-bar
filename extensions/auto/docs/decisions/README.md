# Decisions

Why Auto is built the way it is: one entry per choice that shapes the code.
The code says what the system does; an entry keeps the reason, so a later change can tell a deliberate constraint from an accident.

An entry states the **Decision** (with where the code makes it), **Why**, and its **Cost**.
When a later decision changes an earlier one, update the earlier entry to say so and link the later one.
When a design is replaced, add it to [11](11-rejected-designs-stay-rejected.md) so it is not rebuilt from history.

## Entries

1. [One model, in the background](01-one-model-in-the-background.md)
2. [One user choice is one intent](02-one-user-choice-is-one-intent.md)
3. [Model changes are pure functions](03-model-changes-are-pure-functions.md)
4. [The library is durable; a draft lasts the browser session](04-the-library-is-durable-a-draft-lasts-the-browser-session.md)
5. [Automations store only a test body](05-automations-store-only-a-test-body.md)
6. [Typing and recording merge into one draft](06-typing-and-recording-merge-into-one-draft.md)
7. [The sidebar lends the recorder its port](07-the-sidebar-lends-the-recorder-its-port.md) (superseded by [20](20-auto-owns-its-cdp-recorder-and-driver.md))
8. [Deleting is undone, not confirmed](08-deleting-is-undone-not-confirmed.md)
9. [Ratchets fail in both directions](09-ratchets-fail-in-both-directions.md)
10. [End-to-end tests build into their own folder](10-end-to-end-tests-build-into-their-own-folder.md)
11. [Rejected designs stay rejected](11-rejected-designs-stay-rejected.md)
12. [Automations run in an interpreter](12-automations-run-in-an-interpreter.md)
13. [Recording continues at the record point](13-recording-continues-at-the-record-point.md)
14. [Input and output files are CSV with a shape from an example](14-input-and-output-files-are-csv.md)
15. [The flowchart is a projection of the code](15-the-flowchart-is-a-projection-of-the-code.md)
16. [Variables are plain code](16-variables-are-plain-code.md)
17. [Automations start from any page by going to one](17-automations-start-from-any-page-by-going-to-one.md)
18. [A projection keeps the identity of what did not change](18-a-projection-keeps-the-identity-of-what-did-not-change.md)
19. [A running automation can be watched, paused and changed](19-a-running-automation-can-be-watched-paused-and-changed.md)
20. [Auto owns its CDP recorder and driver](20-auto-owns-its-cdp-recorder-and-driver.md)
