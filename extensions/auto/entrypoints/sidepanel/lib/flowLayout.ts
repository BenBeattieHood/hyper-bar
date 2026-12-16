/**
 * Places a flow's steps for the flowchart: a column centred on x = 0 that reads top to bottom, where a loop or if is a
 * frame around its lists, and a slot between every two steps is where new or moved steps go. Sizes are fixed by the
 * content, so the layout needs no measuring and the view's CSS follows the constants here.
 */
import { switchable, type Flow, type Slot, type Step, type StepField, type StepList } from '../../lib/flow';

export const CARD_WIDTH = 248;
/** A card's title and detail lines. */
export const HEAD_HEIGHT = 48;
export const FIELD_HEIGHT = 32;
export const CODE_LINE_HEIGHT = 16;
/** The most lines a code field shows before it scrolls. */
export const CODE_FIELD_LINES = 6;
/** The row of an open card that switches a click to saving a variable and back. */
export const SWITCH_HEIGHT = 30;
/** The padding under the last field of an open card. */
export const FIELDS_PADDING = 8;
/** The row under an open code step's fields, which goes to the code. */
export const FOOTER_HEIGHT = 28;
export const SLOT_SIZE = 24;
export const GAP = 6;
export const FRAME_PADDING = 12;
/** The label above each list of an if. */
export const BAND_HEIGHT = 22;
export const TERMINAL_WIDTH = 96;
export const TERMINAL_HEIGHT = 30;

export type FlowNodeKind = 'terminal' | 'step' | 'frame' | 'slot';

/** A list's place inside its frame: where its label sits, and the handle its first step hangs from. */
export interface FrameBand {
  label?: string;
  /** The top of the list, relative to the frame. */
  top: number;
  handle: string;
}

export interface FlowNodeLayout {
  id: string;
  kind: FlowNodeKind;
  parentId?: string;
  /** The position relative to the parent frame, or to the chart for the outermost nodes. */
  x: number;
  y: number;
  width: number;
  height: number;
  step?: Step;
  slot?: Slot;
  label?: string;
  /** For a frame: its header's height and the bands of its lists. */
  headHeight?: number;
  bands?: FrameBand[];
}

export interface FlowEdgeLayout {
  id: string;
  source: string;
  sourceHandle?: string;
  target: string;
}

/** A slot's centre in chart coordinates, where a dragged step is dropped. */
export interface SlotTarget {
  slot: Slot;
  nodeId: string;
  x: number;
  y: number;
}

export interface FlowLayout {
  nodes: FlowNodeLayout[];
  edges: FlowEdgeLayout[];
  slots: SlotTarget[];
  /** The widest outermost node, which the chart centres on x = 0. */
  width: number;
  height: number;
}

/** Where the chart sits in its view: a translation in pixels and a zoom. */
export interface ChartViewport {
  x: number;
  y: number;
  zoom: number;
}

/** The size of the view the chart shows in, in pixels. */
export interface ViewSize {
  width: number;
  height: number;
}

/** The room the chart keeps from the edges of its view, in pixels. */
export interface ViewMargins {
  top: number;
  bottom: number;
  side: number;
}

/** The smallest and largest translations on each axis. */
export interface PanRange {
  x: [number, number];
  y: [number, number];
}

export const START_NODE = 'start';
export const END_NODE = 'end';

/** The node id of a step or frame. */
export const stepNodeId = (stepId: string) => `step:${stepId}`;
/** The node id of the + slot at a place in a list. */
export const slotNodeId = (slot: Slot) => `slot:${slot.listId}:${slot.index}`;
/** The handle on a frame that its list's first edge leaves from. */
export const listHandleId = (listId: string) => `list:${listId}`;

/** The step a node shows, from its id. */
export function stepIdOfNode(nodeId: string): string | undefined {
  return nodeId.startsWith('step:') ? nodeId.slice('step:'.length) : undefined;
}

/** Whether a step opens to edit, which shows its fields under its title. */
export function opens(step: Step): boolean {
  return step.fields.length > 0 || step.kind === 'code';
}

/** The lines a field shows: one for a value on one line, up to `CODE_FIELD_LINES` for code on several. */
export function fieldLines(field: StepField): number {
  if (field.kind !== 'code') return 1;
  return Math.min(field.value.split('\n').length, CODE_FIELD_LINES);
}

/** The height of one field row in an open card. */
function fieldHeight(field: StepField): number {
  const lines = fieldLines(field);
  return lines === 1 ? FIELD_HEIGHT : lines * CODE_LINE_HEIGHT + 16;
}

/** The height of a step's card, or of a frame's header, open or not. */
export function headHeight(step: Step, open: boolean): number {
  if (!open || !opens(step)) return HEAD_HEIGHT;
  const fields = step.fields.reduce((total, field) => total + fieldHeight(field), 0);
  return HEAD_HEIGHT + (switchable(step) ? SWITCH_HEIGHT : 0) + fields + FIELDS_PADDING + (step.kind === 'code' ? FOOTER_HEIGHT : 0);
}

/** The width of a card, or of a frame wide enough for its widest step. */
function widthOf(step: Step): number {
  if (step.lists.length === 0) return CARD_WIDTH;
  const inner = Math.max(0, ...step.lists.flatMap((list) => list.steps.map(widthOf)));
  return Math.max(CARD_WIDTH, inner + 2 * FRAME_PADDING);
}

interface Container {
  /** The frame's node id, or undefined for the chart. */
  id?: string;
  /** The width children centre in; 0 for the chart, which centres on x = 0. */
  width: number;
  /** The container's top-left in chart coordinates. */
  absX: number;
  absY: number;
}

/** Lays out a flow, with `openStepId`'s card open to show its fields. */
export function layoutFlow(flow: Flow, openStepId?: string): FlowLayout {
  const nodes: FlowNodeLayout[] = [];
  const edges: FlowEdgeLayout[] = [];
  const slots: SlotTarget[] = [];
  const chart: Container = { width: 0, absX: 0, absY: 0 };

  const connect = (source: string, target: string, sourceHandle?: string) => {
    edges.push({ id: `${source}${sourceHandle ? `#${sourceHandle}` : ''}->${target}`, source, sourceHandle, target });
  };

  const addSlot = (slot: Slot, container: Container, y: number) => {
    const x = (container.width - SLOT_SIZE) / 2;
    const id = slotNodeId(slot);
    nodes.push({ id, kind: 'slot', parentId: container.id, x, y, width: SLOT_SIZE, height: SLOT_SIZE, slot });
    slots.push({ slot, nodeId: id, x: container.absX + x + SLOT_SIZE / 2, y: container.absY + y + SLOT_SIZE / 2 });
  };

  /** Places a list's slots and steps from `top`, and returns its height. */
  const placeList = (list: StepList, container: Container, top: number): number => {
    let y = top;
    if (!list.locked) {
      addSlot({ listId: list.id, index: 0 }, container, y);
      y += SLOT_SIZE + GAP;
    }
    list.steps.forEach((step, index) => {
      y += placeStep(step, container, y) + GAP;
      if (!list.locked) {
        addSlot({ listId: list.id, index: index + 1 }, container, y);
        y += SLOT_SIZE + GAP;
      }
    });
    return y - GAP - top;
  };

  /** Places a step's card or frame at `top`, and returns its height. */
  const placeStep = (step: Step, container: Container, top: number): number => {
    const id = stepNodeId(step.id);
    const width = widthOf(step);
    const x = (container.width - width) / 2;
    const head = headHeight(step, step.id === openStepId);
    if (step.lists.length === 0) {
      nodes.push({ id, kind: 'step', parentId: container.id, x, y: top, width, height: head, step });
      return head;
    }
    const frame: FlowNodeLayout = { id, kind: 'frame', parentId: container.id, x, y: top, width, height: 0, step, headHeight: head, bands: [] };
    nodes.push(frame);
    const inner: Container = { id, width, absX: container.absX + x, absY: container.absY + top };
    let y = head + GAP;
    for (const list of step.lists) {
      if (list.label) y += BAND_HEIGHT;
      const handle = listHandleId(list.id);
      frame.bands!.push({ label: list.label, top: y, handle });
      const [first] = list.steps;
      if (first) connect(id, stepNodeId(first.id), handle);
      y += placeList(list, inner, y) + GAP;
    }
    frame.height = y + FRAME_PADDING - GAP;
    return frame.height;
  };

  const connectList = (list: StepList) => {
    list.steps.forEach((step, index) => {
      const next = list.steps[index + 1];
      if (next) connect(stepNodeId(step.id), stepNodeId(next.id));
      step.lists.forEach(connectList);
    });
  };

  nodes.push({ id: START_NODE, kind: 'terminal', x: -TERMINAL_WIDTH / 2, y: 0, width: TERMINAL_WIDTH, height: TERMINAL_HEIGHT, label: 'Start' });
  let y = TERMINAL_HEIGHT + GAP;
  y += placeList(flow.root, chart, y) + GAP;
  nodes.push({ id: END_NODE, kind: 'terminal', x: -TERMINAL_WIDTH / 2, y, width: TERMINAL_WIDTH, height: TERMINAL_HEIGHT, label: 'End' });
  const steps = flow.root.steps;
  connect(START_NODE, steps.length > 0 ? stepNodeId(steps[0]!.id) : END_NODE);
  connectList(flow.root);
  if (steps.length > 0) connect(stepNodeId(steps[steps.length - 1]!.id), END_NODE);
  const width = Math.max(...nodes.filter((node) => !node.parentId).map((node) => node.width));
  return { nodes, edges, slots, width, height: y + TERMINAL_HEIGHT };
}

/**
 * The translations that keep a chart in view at `zoom`, so it scrolls like a page: Start comes no lower than
 * `margins.top`, End rises no higher than `margins.bottom` above the view's bottom, and a chart that fits across the
 * view stays centred while a wider one pans no further than its sides.
 */
export function panRange(layout: FlowLayout, view: ViewSize, zoom: number, margins: ViewMargins): PanRange {
  const half = (layout.width / 2) * zoom;
  const left = view.width - margins.side - half;
  const right = margins.side + half;
  const top = margins.top;
  const bottom = Math.min(top, view.height - margins.bottom - layout.height * zoom);
  return {
    x: left > right ? [view.width / 2, view.width / 2] : [left, right],
    y: [bottom, top],
  };
}

/** The viewport nearest `viewport` that keeps the chart in view. */
export function keepInView(viewport: ChartViewport, layout: FlowLayout, view: ViewSize, margins: ViewMargins): ChartViewport {
  const { x, y } = panRange(layout, view, viewport.zoom, margins);
  const clamp = (value: number, [min, max]: [number, number]) => Math.min(Math.max(value, min), max);
  return { x: clamp(viewport.x, x), y: clamp(viewport.y, y), zoom: viewport.zoom };
}

/**
 * The chart-coordinate area the view may show at `zoom`: the same bounds as `panRange`, in the form React Flow's
 * `translateExtent` takes, so its own panning, such as while a step is dragged to an edge, stops where the chart does.
 */
export function panExtent(layout: FlowLayout, view: ViewSize, zoom: number, margins: ViewMargins): [[number, number], [number, number]] {
  const { x, y } = panRange(layout, view, zoom, margins);
  return [[-x[1] / zoom, -y[1] / zoom], [(view.width - x[0]) / zoom, (view.height - y[0]) / zoom]];
}

/** Whether moving `stepIds` to `slot` would leave them where they are, or put a step inside itself. */
function idleSlot(flow: Flow, stepIds: readonly string[], slot: Slot): boolean {
  return stepIds.some((id) => {
    const step = flow.steps.get(id);
    if (!step) return true;
    if (slot.listId.startsWith(`${id}/`)) return true;
    return stepIds.length === 1 && slot.listId === step.listId && (slot.index === step.index || slot.index === step.index + 1);
  });
}

/** The slot nearest a point that `stepIds` can move to, within `reach` pixels. */
export function nearestSlot(
  flow: Flow,
  layout: FlowLayout,
  stepIds: readonly string[],
  point: { x: number; y: number },
  reach = 80,
): SlotTarget | undefined {
  let best: SlotTarget | undefined;
  let bestDistance = reach;
  for (const target of layout.slots) {
    if (idleSlot(flow, stepIds, target.slot)) continue;
    const distance = Math.hypot(target.x - point.x, (target.y - point.y) * 1.5);
    if (distance < bestDistance) {
      best = target;
      bestDistance = distance;
    }
  }
  return best;
}
