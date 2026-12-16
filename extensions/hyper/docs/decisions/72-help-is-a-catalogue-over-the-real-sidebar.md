# 72. Help is a catalogue over the real sidebar

**Decision.** Help pages are data, one catalogue in `entrypoints/lib/helpTopics.ts`, drawn by one React page in the extension and on the site.
Each page embeds the real sidebar App in an iframe, limited to the pieces the topic is about, over the user's own model in the extension and over the fake browser on the site.
Help has its own natural-language ranker, `entrypoints/lib/helpSearch.ts`, which scores each section against the question; the ordinary Search index is not used for it.

**Why.** Help written as data can be checked: tests fail when a shortcut, setting or timed message has no help, and both surfaces always show the same words.
An embed of the real App shows the feature as it ships, with the user's own spaces, and works offline because it is part of the extension.
Ordinary Search needs every word to match, which suits names and addresses but fails on sentences such as "I can't find a space".
A small ranker over about fifty sections, with folded synonyms and per-section questions, answers those well and can point at the exact section.

**Cost.** The catalogue must follow the features; the agent guides ask for help to change in the same change as the feature.
Synonyms and phrases are hand-picked, so a new kind of question may need a new `asks` line or synonym.
Each embed runs a full App, so a help page costs as much as a sidebar while it is open.
