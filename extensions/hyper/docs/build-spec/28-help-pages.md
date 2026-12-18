# 28. Help Pages

Hyper's help explains each feature in a few short sections, next to a live slice of the user's own sidebar to try it in.
The words live in one catalogue, `entrypoints/lib/helpTopics.ts`, which the extension's help page and the website's `/help` pages both draw.

## 28.1 Finding help

Typing `help:` at the start of Search, in the sidebar, on the new tab page or in the page overlay, turns it into a `?>` lozenge and limits Search to help.
The question goes after the lozenge; with no question, every topic appears in catalogue order, so the list does not empty while a question is typed.
Backspace in an empty field removes the lozenge and returns to ordinary Search. Settings has a Search help button that opens the same mode.
Questions are in the reader's own words, such as "how can I select more than one bookmark" or "my bookmark got overwritten".
Help search (`entrypoints/lib/helpSearch.ts`) ranks sections, not pages, so a result names the topic and the section that answers the question.

Without the prefix, ordinary Search wants every word to match, so a question would find nothing there.
Search therefore adds up to three help answers to ordinary results:

- When the query reads as a question (it starts with a word such as how, why, what, where, can, I or my, ends with `?`, is "tips", or opens with a lead-in like `how:`), the answers come first.
- When an ordinary query matches no tab, bookmark, history entry or command, the answers follow the web search, so Enter still searches the web.
- Otherwise help topics turn up only on their keywords, ranked below every tab, bookmark and command.

Help search reads questions as people write them:

- Filler words are dropped, and contractions, plurals and verb endings are folded, so "can't find" and "cannot find" meet.
- Synonyms fold onto the words the pages use, so "squares" and "icons" find favourites and "hotkeys" finds shortcuts.
- A few phrases add the idea they stand for: "more than one" means many, "where did … go" means lost, and "got overwritten" means replaced.
- A section's `asks`, its title and its text count for more than its topic's other words, and rarer words count for more than common ones.
- A section that covers more of the question beats one that repeats a single word.
- The last word matches by prefix while it is still being typed, and an unknown word of five letters or more forgives one typo.

## 28.2 Opening help

Choosing a help result sends one `openHelp` intent with its topic and section.
The background shows `help.html#topic/section` in the window's existing help tab, or opens one, so a window holds one help tab unless the user asks for a new tab.
From the new tab page, help replaces that page.
The page scrolls to the section and tints it, with a ring that fades, so the eye lands on the answer.
A section the topic no longer has opens the topic, so an old link still lands somewhere useful.

## 28.3 What each page holds

Each topic has a title, a summary, an intro, sections, a table of keys and clicks for the reader's platform, and an info block about undo.
The info block lists each timed message that can happen on the topic, with its button, and anything on the topic that cannot be undone.
The page uses the new tab page's backdrop and theme.
Every shortcut and timed message in §27.5 appears on some page, and `entrypoints/lib/helpTopics.test.ts` checks it.

The live embed is an iframe of `helpembed.html` running the real sidebar App over the user's own model, showing only the pieces the topic names (top bar, favourites, lists, spaces).
It works offline, because it needs nothing beyond the extension.
On the website, the embed runs the same App over the fake browser ([decision 70](../decisions/70-the-site-runs-hyper-over-a-fake-browser.md)), and the demo's help tab embeds the visitor's demo spaces.

## 28.4 Writing help

- Write in [Mailchimp's voice and tone](https://styleguide.mailchimp.com/voice-and-tone/): plain, brief, warm and helpful.
  Say what to do first, then why it helps.
- Keep each section to a few lines; prefer a list to a paragraph.
- Use British spelling and no em dashes.
- Use the markup the catalogue parses: `**bold**` for names on screen, `[[topic]]` for links, `{key:id}` for a shortcut, and `{mod}` or `{alt}` for modifier keys.
- Give each section `asks`: the questions people would type, in their words rather than Hyper's.
  Add a case to `entrypoints/lib/helpSearch.test.ts` for a question that must land on a section.
- When a feature changes, update its topic in the same change, and say honestly when something cannot be undone.
