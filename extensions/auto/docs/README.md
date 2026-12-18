# Auto docs

Open an index first and read only the entries the task needs.

| Path | Question it answers | Read when |
| --- | --- | --- |
| [decisions/](decisions/README.md) | Why is it built this way? One entry per choice that shapes the code, with its reason and cost. | Before a structural change; add an entry when making one. |
| [debugging.md](debugging.md) | Why does recording, a run, the editor, the flowchart or an e2e run misbehave? CDP recording and playback, interpreter limits, Monaco and React Flow traps, running e2e and its limits. | A failure the code does not explain. |
| [oil-and-grease.md](oil-and-grease.md) | How is a maintenance pass done? | Before refactoring without changing behaviour. |
| [../../../INDEX.md](../../../INDEX.md) | Which file and function does what? Generated from doc comments by `pnpm run index` at the root. | Finding where something lives without opening files. |
| [../README.md](../README.md) | What does Auto do for its user, and how is it developed? | Product behaviour, setup and limitations. |
