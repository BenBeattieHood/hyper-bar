import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  HELP_TOPICS,
  helpKeyLabel,
  helpKeyAction,
  helpKeyShortcutIds,
  helpPlainText,
  parseHelpInline,
  type HelpTopic,
} from './helpTopics';
import { HYPER_SETTINGS } from './hyperSettings';
import { SHORTCUT_IDS } from './shortcuts';

const lines = (topic: HelpTopic) => [
  topic.intro,
  ...topic.sections.flatMap((section) => section.text),
  ...topic.messages.map((message) => message.when),
  ...topic.noUndo ?? [],
];
const everyLine = HELP_TOPICS.flatMap(lines);
/** All of a topic's words as plain text, as help search reads them. */
const plainText = (topic: HelpTopic) => [
  ...lines(topic),
  ...topic.sections.map((section) => section.title),
  ...topic.keys.map((key) => `${helpKeyAction(key)} ${helpKeyLabel(key, 'other')}`),
  ...topic.messages.map((message) => message.text),
  ...topic.keywords,
].map((line) => helpPlainText(line, 'other')).join('\n');
const allText = HELP_TOPICS.map(plainText).join('\n');

/** The messages §27.5 quotes, as patterns: `[space]`, `N` and `…` stand for whatever fills them. */
function specMessages(): RegExp[] {
  const spec = readFileSync(new URL('../../docs/build-spec/27-timed-messages.md', import.meta.url), 'utf8');
  const table = spec.split('## 27.5')[1]?.split('\n## ')[0] ?? '';
  return [...table.matchAll(/"([^"]+)"/g)].map(([, text = '']) => new RegExp(
    `^${text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      .replace('\\[space\\]', '.+?')
      .replace(/\bN\b/, '\\d+')
      .replace('…', '.*')}$`,
  ));
}

describe('help topics', () => {
  it('parses every line, so links and keys all point somewhere real', () => {
    for (const line of everyLine) {
      expect(() => parseHelpInline(line, 'mac')).not.toThrow();
    }
  });

  it('lists every shortcut somewhere', () => {
    const listed = new Set(HELP_TOPICS.flatMap((topic) => [
      ...topic.keys.flatMap(helpKeyShortcutIds),
      ...lines(topic).flatMap((line) => [...line.matchAll(/\{key:(\w+)\}/g)].map(([, id]) => id)),
    ]));
    expect(SHORTCUT_IDS.filter((id) => !listed.has(id))).toEqual([]);
  });

  it('explains every timed message the spec lists', () => {
    const messages = HELP_TOPICS.flatMap((topic) => topic.messages.map((message) => message.text));
    const patterns = specMessages();
    expect(patterns.length).toBeGreaterThan(15);
    expect(patterns.filter((pattern) => !messages.some((text) => pattern.test(text))).map(String)).toEqual([]);
  });

  it('names every setting', () => {
    const titles = HYPER_SETTINGS.map((setting) => setting.title);
    expect(titles.filter((title) => !allText.includes(title))).toEqual([]);
  });

  it('reads as plain words, without markup', () => {
    expect(allText).not.toMatch(/\*\*|\[\[|\{key:|\{mod\}|\{alt\}|\{source\}/);
    expect(allText).toContain('Ctrl+P');
  });

  it('reads key ranges and alternates naturally', () => {
    expect(helpKeyLabel({ shortcut: ['space1', 'space2', 'space9'] }, 'mac')).toBe('⌥1 to ⌥9');
    expect(helpKeyLabel({ does: '', keys: [{ key: 'Click', mod: true }] }, 'other')).toBe('Ctrl+Click');
  });
});
