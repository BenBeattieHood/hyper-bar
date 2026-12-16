# 15. The flowchart is a projection of the code

**Decision.** The editor's Flowchart view draws the code and edits it; it keeps no steps of its own.
`parseFlow` in `entrypoints/lib/flow.ts` turns the code into steps that each know their source range: one per statement, with loops and ifs as frames around their lists.
The chart draws the model's code, and every chart edit (a field, a step switch, an insert, a delete, a move, a wrap) is one intent naming the steps and the code the chart showed, such as `draft.switchStep`.
The controller turns it into a text edit with `editFlow` in `entrypoints/lib/flowEdits.ts` and rebases that onto the draft's current code, as it does typing, so an edit made while the recorder adds steps keeps both.
The model's code reaches Monaco as an undoable edit, so the chart and the code share Monaco's undo history.
`layoutFlow` in `entrypoints/sidepanel/lib/flowLayout.ts` places the nodes from fixed sizes without measuring them, and `FlowchartView.tsx` renders them with React Flow.
A statement the chart does not recognise is a Code step that shows its source.
While the code does not parse, the chart shows the last code that did, with a banner pointing to the line.

**Why.** The code is what runs, what the recorder writes into and what the model stores, so a second model of the steps would need its own merge with every one of those.
Edits as text keep the user's formatting and comments outside the edited step.

**Cost.** Steps are recognised by the shape of their code, so an unusual way of writing a known step shows as a Code step.
An edit that would not parse is refused, so a step cannot be left half-written in the chart.
A chart edit waits for the background, so it shows a moment later than an edit made in the view would.
Monaco stays mounted behind the chart, which keeps its memory while the chart shows.
