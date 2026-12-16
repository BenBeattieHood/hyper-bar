import type { ReactNode } from 'react';
import { Code, Label, type CheckState, type ThreadState } from './GitHubData';

export interface Commit {
  sha: string;
  message: string;
  author: string;
  checks: CheckState;
}

/** One line of a diff: context, added, removed or a hunk header. */
export type DiffLine = [kind: ' ' | '+' | '-' | '@', text: string];

export interface ChangedFile {
  path: string;
  lines: DiffLine[];
}

export type TimelineItem =
  | { type: 'comment'; author: string; age: string; body: ReactNode; role?: string; reactions?: [emoji: string, count: number][] }
  | { type: 'commits'; author: string; age: string; commits: Commit[] }
  | { type: 'review'; author: string; age: string; verdict: 'approved' | 'changes' | 'commented'; body?: ReactNode;
      thread?: { file: ChangedFile; replies: { author: string; age: string; body: ReactNode }[] } }
  | { type: 'event'; icon: 'label' | 'person' | 'ref' | 'merged' | 'branch' | 'eye'; author: string; age: string; text: ReactNode };

export interface Conversation {
  kind: 'pull' | 'issue';
  number: number;
  title: string;
  state: ThreadState;
  author: string;
  age: string;
  base?: string;
  head?: string;
  mergedBy?: string;
  timeline: TimelineItem[];
  reviewers?: { login: string; verdict: 'approved' | 'changes' | 'commented' | 'pending' }[];
  assignees: string[];
  labels: string[];
  project?: string;
  milestone?: string;
  development: { href: string; text: string; detail: string; kind: 'jira' | 'pull' | 'issue' }[];
  checks?: { name: string; detail: string; state: CheckState }[];
  files?: ChangedFile[];
}

const promoteDiff: ChangedFile = {
  path: 'src/waitlist/promote.ts',
  lines: [
    ['@', '@@ -0,0 +1,24 @@'],
    ['+', "import type { Store } from '../store';"],
    ['+', "import { offerHold } from '../holds/offer';"],
    ['+', ''],
    ['+', '/** Offers a released slot to the next customer on its waitlist. */'],
    ['+', 'export async function promote(store: Store, slotId: string, options: PromoteOptions) {'],
    ['+', '  const next = await store.waitlist.peek(slotId);'],
    ['+', '  if (!next) return store.slots.release(slotId);'],
    ['+', '  const expiresAt = (await store.now()) + options.promotionHoldMinutes * 60_000;'],
    ['+', '  await offerHold(store, { slotId, customer: next.customer, expiresAt });'],
    ['+', '  await store.waitlist.remove(next.id);'],
    ['+', '}'],
  ],
};

const cancelDiff: ChangedFile = {
  path: 'src/booking/cancel.ts',
  lines: [
    ['@', '@@ -12,9 +12,11 @@ export async function cancel(store: Store, bookingId: string) {'],
    [' ', '  const booking = await store.bookings.get(bookingId);'],
    [' ', "  if (booking.status === 'cancelled') return booking;"],
    [' ', '  return store.transaction(async (tx) => {'],
    ['-', "    await tx.bookings.update(bookingId, { status: 'cancelled' });"],
    ['-', '    await tx.slots.release(booking.slotId);'],
    ['+', "    await tx.bookings.update(bookingId, { status: 'cancelled' });"],
    ['+', "    tx.emit('slot.released', { slotId: booking.slotId });"],
    ['+', '    await promote(tx, booking.slotId, tx.options);'],
    [' ', '  });'],
    [' ', '}'],
  ],
};

const tzDiff: ChangedFile = {
  path: 'src/slots/generate.ts',
  lines: [
    ['@', '@@ -8,12 +8,16 @@ export function generateSlots(resource: Resource, day: PlainDate) {'],
    ['-', '  const start = new Date(`${day}T${resource.open}`);'],
    ['-', '  const end = new Date(`${day}T${resource.close}`);'],
    ['+', '  const zone = resource.timeZone ?? "UTC";'],
    ['+', '  const start = day.toZonedDateTime({ timeZone: zone, plainTime: resource.open });'],
    ['+', '  const end = day.toZonedDateTime({ timeZone: zone, plainTime: resource.close });'],
    [' ', '  const slots: Slot[] = [];'],
    ['-', '  for (let at = start; at < end; at = addMinutes(at, resource.slotMinutes)) {'],
    ['+', '  for (let at = start; Temporal.ZonedDateTime.compare(at, end) < 0; at = at.add({ minutes: resource.slotMinutes })) {'],
    [' ', '    slots.push({ resource: resource.id, start: at });'],
    [' ', '  }'],
  ],
};

const clockDiff: ChangedFile = {
  path: 'src/holds/expire.ts',
  lines: [
    ['@', '@@ -4,7 +4,7 @@ export async function expireHolds(store: Store) {'],
    ['-', '  const now = Date.now();'],
    ['+', '  const now = await store.now();'],
    [' ', '  const lapsed = await store.holds.expiringBefore(now);'],
    [' ', '  for (const hold of lapsed) await store.holds.release(hold.id);'],
    [' ', '}'],
  ],
};

const pizzaDiff: ChangedFile = {
  path: 'src/games/fraction-pizza/Pizza.tsx',
  lines: [
    ['@', '@@ -0,0 +1,18 @@'],
    ['+', "import { useRive, useStateMachineInput } from '@rive-app/react-canvas';"],
    ['+', ''],
    ['+', '/** The pizza the child slices: a Rive file driven by the game state. */'],
    ['+', 'export function Pizza({ slices, selected }: PizzaProps) {'],
    ['+', "  const { rive, RiveComponent } = useRive({ src: '/animations/pizza.riv', stateMachines: 'Slicing', autoplay: true });"],
    ['+', "  const slicesInput = useStateMachineInput(rive, 'Slicing', 'slices', slices);"],
    ['+', "  const selectedInput = useStateMachineInput(rive, 'Slicing', 'selected', selected);"],
    ['+', '  if (slicesInput) slicesInput.value = slices;'],
    ['+', '  if (selectedInput) selectedInput.value = selected;'],
    ['+', '  return <RiveComponent className="pizza" aria-label={`Pizza cut into ${slices} slices`} />;'],
    ['+', '}'],
  ],
};

const conversations: Record<string, Conversation> = {
  'reservo/reservo/pull/415': {
    kind: 'pull',
    number: 415,
    title: 'Promote the waitlist when a booking is cancelled',
    state: 'open',
    author: 'priya-nair',
    age: '2 days ago',
    base: 'main',
    head: 'waitlist-promotion',
    timeline: [
      {
        type: 'comment', author: 'priya-nair', age: '2 days ago', role: 'Member', reactions: [['🎉', 3], ['👀', 1]],
        body: (
          <>
            <p>When a confirmed booking is cancelled, its slot now goes to the first person on the waitlist instead of straight back into general availability.</p>
            <h3>What changes</h3>
            <ul>
              <li><code>Booking.cancel()</code> emits <code>slot.released</code> inside the same transaction.</li>
              <li><code>Waitlist.promote()</code> places a hold for the next entry, who has 15 minutes to confirm (configurable with <code>promotionHoldMinutes</code>).</li>
              <li>If that hold lapses the next person is offered the slot; when the list is empty the slot is released as before.</li>
            </ul>
            <h3>Notes</h3>
            <p>
              Builds on the server-clock expiry from <a href="https://github.com/reservo/reservo/pull/401">#401</a>, so a promotion hold and a lapsing hold cannot race.
              The locking fix for <a href="https://github.com/reservo/reservo/issues/398">#398</a> will make <code>promote()</code> take the same slot lock.
            </p>
            <p>Jira: <a href="https://reservo.atlassian.net/browse/RES-128">RES-128</a></p>
            <h3>Testing</h3>
            <ul className="site-gh-tasks">
              <li><input type="checkbox" checked readOnly /> Unit tests for promote and lapse</li>
              <li><input type="checkbox" checked readOnly /> Concurrency test with 50 parallel cancellations</li>
              <li><input type="checkbox" readOnly /> Document <code>promotionHoldMinutes</code></li>
            </ul>
          </>
        ),
      },
      {
        type: 'commits', author: 'priya-nair', age: '2 days ago', commits: [
          { sha: '3f2a9c1', message: 'Emit slot.released when a booking is cancelled', author: 'priya-nair', checks: 'success' },
          { sha: '8b41d07', message: 'Add Waitlist.promote with a promotion hold', author: 'priya-nair', checks: 'success' },
          { sha: '5d7a113', message: 'Cover parallel cancellations in tests', author: 'priya-nair', checks: 'success' },
        ],
      },
      { type: 'event', icon: 'label', author: 'priya-nair', age: '2 days ago', text: <>added the <Label name="feature" /> <Label name="waitlist" /> labels</> },
      { type: 'event', icon: 'eye', author: 'priya-nair', age: '2 days ago', text: <>requested reviews from <strong>dmitri-kovac</strong> and <strong>sam-reid</strong></> },
      {
        type: 'review', author: 'dmitri-kovac', age: 'yesterday', verdict: 'commented',
        thread: {
          file: promoteDiff,
          replies: [
            { author: 'dmitri-kovac', age: 'yesterday', body: <p>Should the expiry here come from <code>store.now()</code> too, like the change in #401? Otherwise a slow worker could promote against a stale time.</p> },
            { author: 'priya-nair', age: 'yesterday', body: <p>Good catch, it does now. Fixed in c09e5f2.</p> },
          ],
        },
      },
      {
        type: 'commits', author: 'priya-nair', age: 'yesterday', commits: [
          { sha: 'c09e5f2', message: 'Read the promotion expiry from the store clock', author: 'priya-nair', checks: 'success' },
        ],
      },
      {
        type: 'comment', author: 'jun-park', age: '20 hours ago', role: 'Member', reactions: [['👍', 2]],
        body: <p>Tried this against the example app: cancelling an 18:00 court booking offered the slot to the next person and their hold showed up straight away. The lapse path worked too after 15 minutes.</p>,
      },
      { type: 'review', author: 'sam-reid', age: '3 hours ago', verdict: 'approved', body: <p>Looks great. Let&apos;s ship this in 2.4 once the docs checkbox is done.</p> },
    ],
    reviewers: [{ login: 'sam-reid', verdict: 'approved' }, { login: 'dmitri-kovac', verdict: 'commented' }],
    assignees: ['priya-nair'],
    labels: ['feature', 'waitlist'],
    project: 'Reservo roadmap',
    milestone: 'v2.4',
    development: [
      { kind: 'jira', href: 'https://reservo.atlassian.net/browse/RES-128', text: 'RES-128 Promote the waitlist when a booking is cancelled', detail: 'Jira - In Review' },
    ],
    checks: [
      { name: 'CI / lint', detail: 'Successful in 38s', state: 'success' },
      { name: 'CI / test (node 20)', detail: 'Successful in 2m 4s', state: 'success' },
      { name: 'CI / test (node 22)', detail: 'Successful in 1m 58s', state: 'success' },
      { name: 'CI / build', detail: 'Successful in 47s', state: 'success' },
      { name: 'Docs / preview', detail: 'Successful in 1m 12s', state: 'success' },
    ],
    files: [cancelDiff, promoteDiff],
  },
  'reservo/reservo/pull/412': {
    kind: 'pull',
    number: 412,
    title: 'Add timezone-aware slot generation',
    state: 'open',
    author: 'tomas-alvarez',
    age: '5 days ago',
    base: 'main',
    head: 'tz-slots',
    timeline: [
      {
        type: 'comment', author: 'tomas-alvarez', age: '5 days ago', role: 'Contributor',
        body: (
          <>
            <p>Slots are now generated in the resource&apos;s own time zone instead of the server&apos;s, so a court in Lisbon opens at 07:00 Lisbon time wherever the app runs.</p>
            <Code>{`createCalendar({
  resource: 'court-1',
  timeZone: 'Europe/Lisbon',
  open: '07:00',
  close: '22:00',
});`}</Code>
            <p>Uses <code>Temporal</code> through the polyfill. Resources without a <code>timeZone</code> keep using UTC, so this is not a breaking change.</p>
            <p>See <a href="https://docs.google.com/document/d/availability-rules/edit">Availability rules</a> for how this interacts with closures.</p>
          </>
        ),
      },
      {
        type: 'commits', author: 'tomas-alvarez', age: '5 days ago', commits: [
          { sha: '72be0a4', message: 'Generate slots with Temporal in the resource time zone', author: 'tomas-alvarez', checks: 'success' },
          { sha: 'e1c4f98', message: 'Add spring-forward tests', author: 'tomas-alvarez', checks: 'success' },
        ],
      },
      { type: 'event', icon: 'label', author: 'sam-reid', age: '4 days ago', text: <>added the <Label name="feature" /> <Label name="timezones" /> labels</> },
      {
        type: 'review', author: 'sam-reid', age: '3 days ago', verdict: 'changes',
        body: <p>The DST test covers spring forward but not the autumn fold, where 01:30 happens twice. Could we generate both and mark the second as <code>fold: 1</code>?</p>,
        thread: {
          file: tzDiff,
          replies: [{ author: 'sam-reid', age: '3 days ago', body: <p>Nit: this loop reads more clearly with a <code>while</code> and an explicit <code>next</code>.</p> }],
        },
      },
      { type: 'comment', author: 'tomas-alvarez', age: '5 hours ago', body: <p>Added the fold handling. The new test fails on Node 20 because the polyfill formats offsets differently; looking into it.</p> },
      {
        type: 'commits', author: 'tomas-alvarez', age: '5 hours ago', commits: [
          { sha: '0d93b61', message: 'Handle the autumn fold when generating slots', author: 'tomas-alvarez', checks: 'failure' },
        ],
      },
    ],
    reviewers: [{ login: 'sam-reid', verdict: 'changes' }, { login: 'priya-nair', verdict: 'pending' }],
    assignees: ['tomas-alvarez'],
    labels: ['feature', 'timezones'],
    project: 'Reservo roadmap',
    milestone: 'v2.4',
    development: [],
    checks: [
      { name: 'CI / lint', detail: 'Successful in 41s', state: 'success' },
      { name: 'CI / test (node 20)', detail: 'Failing after 1m 49s', state: 'failure' },
      { name: 'CI / test (node 22)', detail: 'Successful in 2m 2s', state: 'success' },
      { name: 'CI / build', detail: 'Successful in 52s', state: 'success' },
    ],
    files: [tzDiff],
  },
  'reservo/reservo/pull/401': {
    kind: 'pull',
    number: 401,
    title: 'Hold expiry uses the server clock',
    state: 'merged',
    author: 'jun-park',
    age: '1 week ago',
    base: 'main',
    head: 'hold-server-clock',
    mergedBy: 'sam-reid',
    timeline: [
      {
        type: 'comment', author: 'jun-park', age: '1 week ago', role: 'Member',
        body: (
          <>
            <p>Hold expiry was computed with each worker&apos;s local clock, so two workers could disagree about whether a hold had lapsed. Expiry now reads the time from the store with <code>store.now()</code>, which every store implements from its database clock.</p>
            <p>Refs <a href="https://github.com/reservo/reservo/issues/398">#398</a>: this removes the clock skew half of the problem. Two holds lapsing in the same tick still need a lock, which is a separate change.</p>
          </>
        ),
      },
      {
        type: 'commits', author: 'jun-park', age: '1 week ago', commits: [
          { sha: '9f1e7c2', message: 'Add store.now() to every store', author: 'jun-park', checks: 'success' },
          { sha: 'b84a0d5', message: 'Expire holds against the store clock', author: 'jun-park', checks: 'success' },
        ],
      },
      { type: 'event', icon: 'label', author: 'jun-park', age: '1 week ago', text: <>added the <Label name="bug" /> <Label name="holds" /> labels</> },
      { type: 'review', author: 'sam-reid', age: '3 days ago', verdict: 'approved', body: <p>Nice and small. Thanks!</p> },
      { type: 'event', icon: 'merged', author: 'sam-reid', age: '3 days ago', text: <>merged commit <code className="site-gh-sha">a91c3e2</code> into <span className="site-gh-branch">main</span></> },
      { type: 'event', icon: 'branch', author: 'sam-reid', age: '3 days ago', text: <>deleted the <span className="site-gh-branch">hold-server-clock</span> branch</> },
    ],
    reviewers: [{ login: 'sam-reid', verdict: 'approved' }],
    assignees: ['jun-park'],
    labels: ['bug', 'holds'],
    project: 'Reservo roadmap',
    milestone: 'v2.3.1',
    development: [
      { kind: 'issue', href: 'https://github.com/reservo/reservo/issues/398', text: 'Double booking when two holds expire at once', detail: 'reservo/reservo#398' },
    ],
    checks: [
      { name: 'CI / lint', detail: 'Successful in 36s', state: 'success' },
      { name: 'CI / test (node 20)', detail: 'Successful in 1m 51s', state: 'success' },
      { name: 'CI / test (node 22)', detail: 'Successful in 1m 47s', state: 'success' },
    ],
    files: [clockDiff],
  },
  'reservo/reservo/issues/398': {
    kind: 'issue',
    number: 398,
    title: 'Double booking when two holds expire at once',
    state: 'open',
    author: 'lena-fischer',
    age: '6 days ago',
    timeline: [
      {
        type: 'comment', author: 'lena-fischer', age: '6 days ago', role: 'Contributor', reactions: [['👍', 5]],
        body: (
          <>
            <p>When two holds on the same slot lapse within the same second, both waitlisted customers can be offered the slot and it ends up double booked.</p>
            <h3>Steps to reproduce</h3>
            <ol>
              <li>Fill <code>court-1</code> at 18:00 and add two customers to its waitlist.</li>
              <li>Create two holds that expire at the same instant.</li>
              <li>Run two workers that call <code>expireHolds()</code> together.</li>
            </ol>
            <Code>{`await Promise.all([worker1.expireHolds(), worker2.expireHolds()]);
const bookings = await calendar.bookings('2026-12-14T18:00');
expect(bookings).toHaveLength(1); // receives 2`}</Code>
            <p><strong>Expected:</strong> one booking; the other customer stays on the waitlist.<br /><strong>Actual:</strong> two confirmed bookings for the same slot.</p>
            <p>reservo 2.3.0, Postgres store, two worker processes.</p>
          </>
        ),
      },
      { type: 'event', icon: 'label', author: 'sam-reid', age: '6 days ago', text: <>added the <Label name="bug" /> <Label name="holds" /> <Label name="priority: high" /> labels</> },
      { type: 'event', icon: 'person', author: 'sam-reid', age: '6 days ago', text: <>assigned <strong>jun-park</strong></> },
      { type: 'event', icon: 'ref', author: 'jun-park', age: '1 week ago', text: <>mentioned this issue in <a href="https://github.com/reservo/reservo/pull/401">Hold expiry uses the server clock #401</a></> },
      { type: 'comment', author: 'jun-park', age: '3 days ago', role: 'Member', body: <p>#401 removes the clock skew, which makes this rarer, but two expiries in the same tick can still both promote. I think we need a row lock on the slot while promoting.</p> },
      { type: 'comment', author: 'dmitri-kovac', age: '2 days ago', role: 'Member', reactions: [['👍', 2]], body: <p>Agreed. In Postgres <code>SELECT ... FOR UPDATE</code> on the slot row should do it; the memory store can use a per-slot mutex.</p> },
      { type: 'comment', author: 'priya-nair', age: 'yesterday', role: 'Member', body: <p>This touches the waitlist promotion in <a href="https://github.com/reservo/reservo/pull/415">#415</a>, so I&apos;ll make <code>promote()</code> take the same lock once it lands.</p> },
    ],
    assignees: ['jun-park'],
    labels: ['bug', 'holds', 'priority: high'],
    project: 'Reservo roadmap',
    milestone: 'v2.4',
    development: [
      { kind: 'pull', href: 'https://github.com/reservo/reservo/pull/401', text: 'Hold expiry uses the server clock', detail: 'reservo/reservo#401 - Merged' },
    ],
  },
  'mathsquest/web/pull/57': {
    kind: 'pull',
    number: 57,
    title: 'Fraction pizza game with a Rive animation',
    state: 'open',
    author: 'amara-okafor',
    age: '4 days ago',
    base: 'main',
    head: 'fraction-pizza',
    timeline: [
      {
        type: 'comment', author: 'amara-okafor', age: '4 days ago', role: 'Member', reactions: [['🍕', 4], ['❤️', 2]],
        body: (
          <>
            <p>Adds a fractions game: children cut a pizza into equal slices, then tap the slices that make the fraction they are asked for (&quot;Can you give Robo 3/8 of the pizza?&quot;).</p>
            <div className="site-gh-shot" aria-hidden="true"><span className="site-gh-pizza" /></div>
            <h3>How the animation works</h3>
            <p>
              The pizza is <code>animations/pizza.riv</code> with a <code>Slicing</code> state machine. The game drives three inputs: <code>slices</code> (number), <code>selected</code> (number) and <code>celebrate</code> (trigger).
              I followed the <a href="https://rive.app/docs/editor/state-machine/state-machine">state machine guide</a> for the inputs and the <a href="https://rive.app/docs/runtimes/web/web-js">web runtime docs</a> for loading it.
            </p>
            <h3>Wording</h3>
            <p>Questions use the same words as <a href="https://www.mathsisfun.com/fractions.html">Maths is Fun&apos;s fractions page</a> (&quot;numerator&quot; only appears from age 9).</p>
            <ul className="site-gh-tasks">
              <li><input type="checkbox" checked readOnly /> Halves, quarters and eighths</li>
              <li><input type="checkbox" checked readOnly /> Celebration animation</li>
              <li><input type="checkbox" readOnly /> Thirds and sixths</li>
            </ul>
          </>
        ),
      },
      {
        type: 'commits', author: 'amara-okafor', age: '4 days ago', commits: [
          { sha: '2ab7e90', message: 'Add the pizza Rive file and state machine', author: 'amara-okafor', checks: 'success' },
          { sha: 'f6c013d', message: 'Fraction pizza game screen', author: 'amara-okafor', checks: 'success' },
          { sha: '81d4b2a', message: 'Celebrate a right answer', author: 'amara-okafor', checks: 'success' },
        ],
      },
      { type: 'event', icon: 'label', author: 'amara-okafor', age: '4 days ago', text: <>added the <Label name="game" /> <Label name="animation" /> labels</> },
      { type: 'comment', author: 'jun-park', age: '3 days ago', role: 'Member', body: <p>Love it. On a small tablet the slice tap areas feel tight; could each hit area be at least 44px?</p> },
      { type: 'comment', author: 'amara-okafor', age: '2 days ago', role: 'Member', body: <p>Done, slices now grow their hit area towards the crust. Also slowed the celebration down a little after testing with my niece.</p> },
      {
        type: 'commits', author: 'amara-okafor', age: '2 days ago', commits: [
          { sha: '6e2f4c7', message: 'Bigger hit areas for slices', author: 'amara-okafor', checks: 'success' },
        ],
      },
      { type: 'event', icon: 'eye', author: 'amara-okafor', age: '2 days ago', text: <>requested a review from <strong>jun-park</strong></> },
    ],
    reviewers: [{ login: 'jun-park', verdict: 'pending' }, { login: 'wei-chen', verdict: 'pending' }],
    assignees: ['amara-okafor'],
    labels: ['game', 'animation'],
    milestone: 'Spring term games',
    development: [],
    checks: [
      { name: 'CI / test', detail: 'Successful in 1m 34s', state: 'success' },
      { name: 'CI / build', detail: 'Successful in 44s', state: 'success' },
      { name: 'Preview / deploy', detail: 'Successful in 58s', state: 'success' },
    ],
    files: [pizzaDiff],
  },
};

/** The conversation at `owner/repo/(pull|issues)/number`, if the demo has written one. */
export const conversationFor = (path: string) => conversations[path];
