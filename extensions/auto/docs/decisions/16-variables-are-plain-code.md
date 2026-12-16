# 16. Variables are plain code

**Decision.** A variable in the flowchart is a `const` in the code, and a use of one is a reference in a string or template literal.
A Save variable step is `const name = await <locator>.innerText()`, or `.inputValue()` for a form field, and the step's Click and Save variable switch rewrites one shape into the other (`switchStep` in `entrypoints/lib/flowVariables.ts`).
`parseFlow` in `entrypoints/lib/flow.ts` tracks which text variables are in scope at each step, including the columns of a loop over an input file's rows, and reads a text field as parts: text, and variables shown as lozenges by `VariableTextInput.tsx`.
Writing parts back gives a plain string, a bare variable, or a template literal.
Renaming a variable renames its references through Babel's scope analysis (`renameVariable`), and is refused when the new name would shadow or be shadowed by another binding.
Switching a used variable back to Click is refused with the lines that use it.

**Why.** The flowchart is a projection of the code ([decision 15](15-the-flowchart-is-a-projection-of-the-code.md)), so a variable store beside the code would need its own merge with recording, undo and typing.
A `const` and a template literal are what a user would write by hand, and they run and type check unchanged.

**Cost.** Only templates whose expressions are plain references show as lozenges; any other expression shows its field as code.
A variable's type is not inferred, so only bindings Auto knows hold text (saved values, loop counters and input file columns) are offered.
