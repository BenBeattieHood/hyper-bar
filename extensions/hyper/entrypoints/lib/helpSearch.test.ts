import { describe, expect, it } from 'vitest';
import { HELP_TOPICS, helpSectionId } from './helpTopics';
import { helpScopeQuery, helpSearchItemTarget, helpSearchTerms, isHelpQuestion, searchHelp, HelpSearch } from './helpSearch';

const help = new HelpSearch();
const answer = (query: string) => help.search(query, 1)[0];

describe('help search', () => {
  it.each([
    ['how to copy bookmarks', 'select-and-drag', 'copy-cut-and-paste'],
    ['I can’t find a space', 'archive', 'see-your-archived-spaces'],
    ['my bookmark got overwritten', 'tabs-and-bookmarks', 'bookmark-a-tab-and-keep-it-up-to-date'],
    ['tips', 'tips', undefined],
    ['what are the squares at the top for', 'tabs-and-bookmarks', 'favourites'],
    ['how can I select more than one bookmark', 'select-and-drag', 'select-more-than-one'],
    ['how do I undo closing a tab', 'tabs-and-bookmarks', 'recent-tabs'],
    ['where did my tabs go', 'sessions', 'after-a-restart'],
    ['what are the dots at the bottom', 'spaces', 'switch-spaces'],
    ['too many tabs', 'duplicates', 'close-lots-at-once'],
    ['restore deleted space', 'spaces', 'delete-a-space'],
    ['unarchive', 'archive', 'bring-one-back'],
    ['hyper uses too much memory', 'duplicates', 'sleeping-tabs'],
    ['open the same page twice', 'duplicates', 'when-you-want-a-copy'],
    ['turn off deduplication', 'duplicates', 'choose-how-hard-hyper-tries'],
    ['why did my tab move after deduplicating', 'duplicates', 'hyper-reuses-tabs'],
    ['what is duplicate prevented', 'duplicates', 'choose-how-hard-hyper-tries'],
    ['tabs grouped in one space but not another', 'tabs-and-bookmarks', 'tabs'],
    ['sync tabs to my phone', 'sessions', 'on-your-other-devices'],
    ['how do I get help from settings', 'search', 'search-these-help-pages'],
  ])('answers “%s” with %s#%s', (query, topic, section) => {
    expect(answer(query)).toEqual({ topic, ...(section ? { section } : {}) });
  });

  it('folds the words people use onto the words the pages use', () => {
    expect(helpSearchTerms('Hotkeys')).toEqual(helpSearchTerms('shortcut'));
    expect(helpSearchTerms('can’t see')).toContain(helpSearchTerms('missing')[0]);
    expect(helpSearchTerms('more than one')).toContain(helpSearchTerms('multiple')[0]);
  });

  it('forgives a typo in an unknown word but not a near miss of a real one', () => {
    expect(answer('archve')?.topic).toBe('archive');
    expect(help.search('broom').map((target) => target.topic)).not.toContain('spaces');
  });

  it('matches a word still being typed by its start', () => {
    expect(answer('arch')?.topic).toBe('archive');
  });

  it('finds nothing for words no page uses', () => {
    expect(help.search('zebra giraffe ')).toEqual([]);
  });

  it.each([
    ['how: manage spaces', true],
    ['I can’t find a space', true],
    ['my bookmark got overwritten', true],
    ['tips', true],
    ['spaces?', true],
    ['how', false],
    ['github pull requests', false],
    ['island holiday', false],
  ])('reads “%s” as a question to Hyper: %s', (query, expected) => {
    expect(isHelpQuestion(query)).toBe(expected);
  });

  it('gives each section an anchor of its own', () => {
    for (const topic of HELP_TOPICS) {
      const ids = topic.sections.map(helpSectionId);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  it('opens the section a Search result names', () => {
    const [item] = searchHelp('what does the broom do', 1);
    expect(item?.id).toBe('help:duplicates#sweep-up');
    expect(item && helpSearchItemTarget(item)).toEqual({ section: 'sweep-up', topic: 'duplicates' });
    expect(helpScopeQuery('Help:  tips ')).toBe('tips ');
  });
});
