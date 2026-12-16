/**
 * Search over the help pages, for questions as people ask them: "how can I
 * select more than one bookmark", "I can't find a space", "tips". Ordinary
 * Search wants every word to match, which suits titles and addresses but fails
 * on a sentence, so help keeps its own ranking. It drops the words that carry
 * no meaning, folds word endings and everyday names onto Hyper's own
 * (squares are favourites), weighs each remaining word by how few sections
 * use it, and answers with the section that covers the most of the question.
 */
import {
  HELP_TOPICS,
  helpKeyAction,
  helpKeyLabel,
  helpPlainText,
  helpSectionId,
  isHelpTopicId,
  type HelpMessage,
  type HelpTopic,
  type HelpTopicId,
} from './helpTopics';
import type { SearchItem } from './search';

/** Where a help result leads: a topic, and the section that answers the query. */
export interface HelpTarget {
  topic: HelpTopicId;
  section?: string;
}

const STOP_WORDS = new Set(`
  a about after again all also am an and any anyway are as at be been before being but by
  can could did do does doing done each else even ever for from get gets getting go goes going
  got had has have having he her here hers him his how i if in into is it its just let lets
  like may me might mine more most much must my myself need needs no not now of off on once
  one only onto or other our out over own please really same she should so some such than
  that the their them then there these they thing things this those through to too try
  trying under until up us very versus vs want wants was way ways we went were what whats when where
  which while who whom whose why will with within without would yes yet you your yours
`.trim().split(/\s+/));

/**
 * Everyday words for Hyper's things, each group folded onto its first word.
 * Both the pages and the query pass through it, so a page needs only Hyper's word.
 */
const SYNONYMS: readonly (readonly string[])[] = [
  ['favourite', 'favorite', 'tile', 'square', 'icon', 'pinned'],
  ['many', 'multiple', 'several', 'multi', 'multiselect', 'bulk', 'lots', 'bunch', 'batch'],
  ['select', 'selection', 'highlight'],
  ['lost', 'missing', 'disappear', 'disappeared', 'vanish', 'vanished', 'gone'],
  ['find', 'locate', 'look', 'search', 'seek'],
  ['replace', 'overwrite', 'overwritten', 'overwrote', 'clobber', 'override', 'overridden'],
  ['undo', 'oops', 'mistake', 'accident', 'accidentally', 'accidental', 'wrong'],
  ['restore', 'recover', 'retrieve', 'reopen', 'unclose', 'unhide'],
  ['tip', 'trick', 'hint', 'hack', 'advice', 'secret', 'tricks'],
  ['key', 'keyboard', 'shortcut', 'hotkey', 'keybinding', 'keystroke'],
  ['space', 'workspace', 'profile'],
  ['delete', 'remove', 'erase', 'bin', 'trash', 'rubbish', 'wipe'],
  ['close', 'shut', 'kill'],
  ['move', 'transfer', 'send', 'relocate'],
  ['copy', 'clipboard'],
  ['create', 'make', 'add', 'new'],
  ['device', 'phone', 'mobile', 'laptop', 'computer', 'desktop', 'tablet', 'machine'],
  ['sync', 'synchronise', 'synchronize', 'synced', 'syncing'],
  ['safe', 'secure', 'security', 'privacy', 'private', 'trust', 'trustworthy', 'spy', 'tracking', 'track'],
  ['memory', 'ram', 'sleep', 'hibernate', 'suspend', 'discard', 'unload'],
  ['fast', 'quick', 'slow', 'speed', 'performance', 'lag', 'laggy'],
  ['duplicate', 'dedupe', 'deduplicate', 'deduplication', 'twice'],
  ['reload', 'refresh'],
  ['message', 'notification', 'toast', 'popup', 'notice', 'banner', 'countdown', 'timer', 'ring'],
  ['offline', 'internet', 'connection', 'wifi', 'network'],
  ['setting', 'preference', 'option', 'config', 'configure', 'configuration'],
  ['colour', 'color'],
  ['customise', 'customize', 'personalise', 'personalize'],
  ['dot', 'circle', 'pagination', 'bubble'],
  ['archive', 'park', 'shelve', 'stash'],
  ['command', 'palette', 'action'],
  ['bookmark', 'bookmarked', 'save', 'saved'],
  ['tab', 'tabbed'],
  ['session', 'backup', 'crash', 'restart'],
  ['rename', 'name', 'title', 'retitle'],
  ['source', 'github', 'licence', 'license', 'code'],
];

/** Phrases that mean more than their words do, each adding the word it means before the words are split. */
const PHRASES: readonly (readonly [RegExp, string])[] = [
  [/\b(?:more than one|one or more|two or more|a few|at once|at the same time|all at once)\b/g, 'many'],
  [/\b(?:can ?not|could ?not|unable to|ca not|did not|does not|do not) (?:find|see|locate)\b/g, 'lost'],
  [/\bwhere (?:did|has|have|do|does|is|are) .+ (?:go|gone|went)\b/g, 'lost'],
  [/\b(?:got|was|were|been|keeps? getting|get) (?:changed|replaced|overwritten|updated)\b/g, 'replace'],
  [/\bdrag(?:ging)? and drop(?:ping)?\b/g, 'drag'],
  [/\btoo many\b/g, 'overload'],
  [/\bopen source\b/g, 'source'],
  [/\bun-?archiv\w*/g, 'restore archive'],
  [/\bnew tab page\b/g, 'newtab'],
];

/** A word's stem: enough suffix folding that "moving", "moved" and "moves" meet. */
function stem(word: string): string {
  let result = word;
  if (result.length > 4 && result.endsWith('ies')) result = `${result.slice(0, -3)}y`;
  else if (result.length > 4 && result.endsWith('ied')) result = `${result.slice(0, -3)}y`;
  else if (result.length > 4 && /(?:ss|x|ch|sh)es$/.test(result)) result = result.slice(0, -2);
  else if (result.length > 3 && result.endsWith('s') && !/(?:ss|us|is)$/.test(result)) result = result.slice(0, -1);
  if (result.length > 5 && result.endsWith('ing')) result = result.slice(0, -3);
  else if (result.length > 4 && result.endsWith('ed')) result = result.slice(0, -2);
  else if (result.length > 5 && result.endsWith('ly')) result = result.slice(0, -2);
  if (/([b-df-hj-np-tv-z])\1$/.test(result) && !/(?:ss|ll)$/.test(result)) result = result.slice(0, -1);
  if (result.length > 3 && result.endsWith('e')) result = result.slice(0, -1);
  return result;
}

const synonymStems = new Map<string, string>();
for (const [canonical, ...others] of SYNONYMS) {
  if (!canonical) continue;
  for (const word of [canonical, ...others]) synonymStems.set(stem(word), stem(canonical));
}

/** Text as the words help search compares: lower case, no filler words, stemmed and folded onto Hyper's terms. */
export function helpSearchTerms(text: string): string[] {
  let normal = text.normalize('NFKD').replace(/\p{M}/gu, '').toLocaleLowerCase()
    .replace(/[’‘`]/g, '\'')
    .replace(/\b(can|won|don|didn|doesn|isn|aren|wasn|weren|couldn|shouldn|wouldn|haven|hasn)'?t\b/g, (_, verb: string) =>
      `${verb === 'won' ? 'will' : verb === 'can' ? 'can' : verb.replace(/n$/, '')} not`)
    .replace(/'(?:s|re|ve|ll|d|m)\b/g, '');
  for (const [pattern, meaning] of PHRASES) normal = normal.replace(pattern, (phrase) => `${phrase} ${meaning} `);
  return normal.split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word && !STOP_WORDS.has(word))
    .map((word) => {
      const stemmed = stem(word);
      return synonymStems.get(stemmed) ?? stemmed;
    });
}

/** What a timed message's button does, in the words people use for it. */
const MESSAGE_ACTIONS: Readonly<Record<HelpMessage['kind'], string>> = {
  feedback: 'copy',
  'opt-in': 'yes',
  'opt-out': 'cancel',
  undo: 'undo',
};

/** How much a word counts where it appears: a question or title says what a section is about far more than its body does. */
const WEIGHT = {
  ask: 4,
  keyword: 2.5,
  other: 0.75,
  sectionText: 1.5,
  sectionTitle: 3,
  summary: 1.5,
  topicText: 1,
  topicTitle: 3,
} as const;

interface HelpDocument {
  section?: string;
  topic: HelpTopic;
  /** Each term in the section or its topic, with the weight of the strongest place it appears. */
  weights: ReadonlyMap<string, number>;
  /** The terms only the section itself holds, so a topic-wide match does not pick one section over another. */
  own: ReadonlySet<string>;
}

/** A word in the section itself counts on top of the topic, so the section that says it wins over its siblings. */
const SECTION_BONUS = 0.5;

/** Adds a field's terms to a weight map, keeping each term's strongest weight. */
function weigh(weights: Map<string, number>, lines: readonly string[], weight: number): void {
  for (const term of lines.flatMap((line) => helpSearchTerms(helpPlainText(line, 'other')))) {
    weights.set(term, Math.max(weights.get(term) ?? 0, weight));
  }
}

/** One searchable document for each section, carrying its topic's words too, and one for a topic with no sections. */
function helpDocuments(topics: readonly HelpTopic[]): HelpDocument[] {
  return topics.flatMap((topic) => {
    const topicWeights = new Map<string, number>();
    weigh(topicWeights, [topic.title], WEIGHT.topicTitle);
    weigh(topicWeights, topic.keywords, WEIGHT.keyword);
    weigh(topicWeights, [topic.summary], WEIGHT.summary);
    weigh(topicWeights, [topic.intro], WEIGHT.topicText);
    weigh(topicWeights, [
      ...topic.keys.map((key) => `${helpKeyAction(key)} ${helpKeyLabel(key, 'other')}`),
      ...topic.messages.flatMap((message) => [`${MESSAGE_ACTIONS[message.kind]} ${message.text}`, message.when]),
      ...topic.noUndo ?? [],
      ...topic.embed ? [topic.embed.caption] : [],
    ], WEIGHT.other);
    if (!topic.sections.length) return [{ own: new Set<string>(), topic, weights: topicWeights }];
    return topic.sections.map((section): HelpDocument => {
      const sectionWeights = new Map<string, number>();
      weigh(sectionWeights, [section.title], WEIGHT.sectionTitle);
      weigh(sectionWeights, section.asks ?? [], WEIGHT.ask);
      weigh(sectionWeights, section.text, WEIGHT.sectionText);
      const weights = new Map(topicWeights);
      for (const [term, weight] of sectionWeights) {
        weights.set(term, Math.max(weights.get(term) ?? 0, weight) + weight * SECTION_BONUS);
      }
      return { own: new Set(sectionWeights.keys()), section: helpSectionId(section), topic, weights };
    });
  });
}

/** Whether two terms are one edit apart, to forgive a typo in a longer word. */
function oneEditApart(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1 || a === b) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
  return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
}

const TYPO_FACTOR = 0.6;
const PREFIX_FACTOR = 0.8;
/** Results scoring less than this share of the best are dropped, so a question brings up its answers and not every page. */
const RELEVANCE_FLOOR = 0.3;

/** Ranks help documents for a question, best first, one result per topic. */
export class HelpSearch {
  private readonly documents: readonly HelpDocument[];
  private readonly frequency = new Map<string, number>();
  private readonly vocabulary: readonly string[];

  constructor(topics: readonly HelpTopic[] = HELP_TOPICS) {
    this.documents = helpDocuments(topics);
    for (const document of this.documents) {
      for (const term of document.weights.keys()) this.frequency.set(term, (this.frequency.get(term) ?? 0) + 1);
    }
    this.vocabulary = [...this.frequency.keys()];
  }

  /** The page terms a query term stands for, with how closely each matches. */
  private expand(term: string, last: boolean): Map<string, number> {
    const matches = new Map<string, number>();
    const known = this.frequency.has(term);
    if (known) matches.set(term, 1);
    for (const candidate of this.vocabulary) {
      if (candidate === term) continue;
      if (last && term.length >= 2 && candidate.startsWith(term)) matches.set(candidate, PREFIX_FACTOR);
      // A word the pages use is no typo, so it does not also match its neighbours.
      else if (!known && term.length >= 5 && oneEditApart(term, candidate)) matches.set(candidate, TYPO_FACTOR);
    }
    return matches;
  }

  /** How rare a term is among the documents: a word on every page tells them apart least. */
  private rarity(term: string): number {
    return Math.log(1 + this.documents.length / (this.frequency.get(term) ?? this.documents.length));
  }

  /** The topics that answer a question, each with the section that answers it best, best first. */
  search(query: string, limit = Number.POSITIVE_INFINITY): HelpTarget[] {
    const typedTerms = helpSearchTerms(query);
    const stillTyping = !/[\s\p{P}]$/u.test(query);
    const terms = [...new Set(typedTerms)].map((term, index, all) => ({
      matches: this.expand(term, stillTyping && index === all.length - 1 && term === typedTerms.at(-1)),
    })).filter(({ matches }) => matches.size);
    if (!terms.length) return [];
    const scored = this.documents.map((document) => {
      let score = 0;
      let own = 0;
      let covered = 0;
      for (const { matches } of terms) {
        let best = 0;
        let bestOwn = 0;
        for (const [term, closeness] of matches) {
          const value = (document.weights.get(term) ?? 0) * closeness * this.rarity(term);
          best = Math.max(best, value);
          if (document.own.has(term)) bestOwn = Math.max(bestOwn, value);
        }
        if (best) covered++;
        score += best;
        own += bestOwn;
      }
      // A section that answers the whole question beats one that echoes a single word loudly.
      const coverage = covered / terms.length;
      return { document, own, score: score * coverage * coverage };
    });
    const best = new Map<HelpTopicId, typeof scored[number]>();
    for (const entry of scored) {
      if (!entry.score) continue;
      const current = best.get(entry.document.topic.id);
      if (!current || entry.score > current.score || (entry.score === current.score && entry.own > current.own)) {
        best.set(entry.document.topic.id, entry);
      }
    }
    const ranked = [...best.values()].sort((a, b) => b.score - a.score);
    const floor = (ranked[0]?.score ?? 0) * RELEVANCE_FLOOR;
    return ranked.filter((entry) => entry.score >= floor).slice(0, limit).map(({ document, own }) => ({
      topic: document.topic.id,
      // Only a section that matched words of its own is the answer; otherwise the topic is.
      ...(own > 0 && document.section ? { section: document.section } : {}),
    }));
  }
}

/** A help page as a Search result, matching `content`. */
function helpSearchItem(topic: HelpTopic, content?: string, section?: { id: string; title: string }): SearchItem {
  return {
    ...(content === undefined ? {} : { content }),
    detail: section?.title ?? topic.summary,
    id: `help:${topic.id}${section ? `#${section.id}` : ''}`,
    kind: 'help',
    source: 'help',
    title: topic.title,
  };
}

/**
 * Help pages among everything else in Search. They match on their title,
 * summary and keywords only, so a common word does not bring up every page, and
 * having no address they rank below every tab, bookmark and history entry.
 */
export const HELP_SEARCH_ITEMS: readonly SearchItem[] = HELP_TOPICS.map((topic) =>
  helpSearchItem(topic, topic.keywords.join(' ')));

/** Every help page, in the order the help page lists them, for `help:` with nothing after it. */
export const HELP_TOPIC_SEARCH_ITEMS: readonly SearchItem[] = HELP_TOPICS.map((topic) => helpSearchItem(topic));

let helpSearchIndex: HelpSearch | undefined;

/** Help results for a question, each leading to the section that answers it. */
export function searchHelp(query: string, limit?: number): SearchItem[] {
  if (!query.trim()) return HELP_TOPIC_SEARCH_ITEMS.slice(0, limit);
  helpSearchIndex ??= new HelpSearch();
  return helpSearchIndex.search(query, limit).map(({ section, topic: id }) => {
    const topic = HELP_TOPICS.find((entry) => entry.id === id) as HelpTopic;
    const match = section ? topic.sections.find((entry) => helpSectionId(entry) === section) : undefined;
    return helpSearchItem(topic, undefined, match && { id: section as string, title: match.title });
  });
}

const QUESTION_START = /^(?:how|why|what|whats|what's|where|when|which|who|can|cant|can't|cannot|could|should|does|do|is|are|i|im|i'm|my|help)\s+\S/;

/**
 * Whether an ordinary query reads as a question to Hyper, such as "how do I
 * copy bookmarks", "my bookmark got overwritten", "tips" or "how: manage spaces".
 */
export function isHelpQuestion(query: string): boolean {
  const normal = query.trim().toLocaleLowerCase().replace(/[’‘`]/g, '\'')
    .replace(/^(\p{L}+):\s*/u, '$1 ');
  return normal.endsWith('?') || /^tips?$/.test(normal) || QUESTION_START.test(normal);
}

const HELP_SCOPE_PREFIX = 'help:';

/** What to look for in help when a query starts `help:`, or undefined when it is an ordinary query. */
export function helpScopeQuery(query: string): string | undefined {
  const trimmed = query.trimStart();
  return trimmed.slice(0, HELP_SCOPE_PREFIX.length).toLocaleLowerCase() === HELP_SCOPE_PREFIX
    ? trimmed.slice(HELP_SCOPE_PREFIX.length).trimStart()
    : undefined;
}

/** The topic and section a help Search result opens. */
export function helpSearchItemTarget(item: Pick<SearchItem, 'id' | 'kind'>): HelpTarget | undefined {
  if (item.kind !== 'help' || !item.id.startsWith('help:')) return undefined;
  const [topic, section] = item.id.slice('help:'.length).split('#');
  if (!isHelpTopicId(topic)) return undefined;
  return { topic, ...(section ? { section } : {}) };
}
