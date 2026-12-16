import { describe, expect, it } from 'vitest';
import { parseFlow, type Flow } from '../../entrypoints/lib/flow';
import {
  CARD_WIDTH,
  FRAME_PADDING,
  HEAD_HEIGHT,
  keepInView,
  layoutFlow,
  nearestSlot,
  panExtent,
  panRange,
  slotNodeId,
  stepNodeId,
  type FlowLayout,
} from '../../entrypoints/sidepanel/lib/flowLayout';

function flowOf(code: string): Flow {
  const result = parseFlow(code);
  if (!result.ok) throw new Error(result.message);
  return result.flow;
}

const CODE = [
  `await page.goto('https://example.com');`,
  'for (let i = 0; i < 2; i++) {',
  `  if (await page.getByText('More').isVisible()) {`,
  `    await page.getByText('More').click();`,
  '  }',
  '}',
].join('\n');

const node = (layout: FlowLayout, id: string) => layout.nodes.find((candidate) => candidate.id === id)!;

describe('layoutFlow', () => {
  it('stacks steps between slots from Start to End, and nests loops and ifs in frames', () => {
    const layout = layoutFlow(flowOf(CODE));
    const loop = node(layout, stepNodeId('root/1'));
    const branch = node(layout, stepNodeId('root/1/body/0'));
    const click = node(layout, stepNodeId('root/1/body/0/then/0'));
    expect([loop.kind, branch.kind, click.kind]).toEqual(['frame', 'frame', 'step']);
    expect(branch.parentId).toBe(loop.id);
    expect(click.parentId).toBe(branch.id);
    expect(loop.width).toBe(CARD_WIDTH + 4 * FRAME_PADDING);
    expect(layout.width).toBe(loop.width);
    expect(branch.bands!.map((band) => band.label)).toEqual(['Then', 'Else']);
    // Everything centres on x = 0, whatever frame holds it.
    expect(loop.x + loop.width / 2).toBe(0);
    expect(branch.x + branch.width / 2).toBe(loop.width / 2);
    expect(click.x + click.width / 2).toBe(branch.width / 2);
    expect(layout.edges.map((edge) => `${edge.source}${edge.sourceHandle ? `#${edge.sourceHandle}` : ''}>${edge.target}`).sort()).toEqual([
      'start>step:root/0',
      'step:root/0>step:root/1',
      'step:root/1#list:root/1/body>step:root/1/body/0',
      'step:root/1/body/0#list:root/1/body/0/then>step:root/1/body/0/then/0',
      'step:root/1>end',
    ].sort());
    expect(layout.slots.map((target) => slotNodeId(target.slot))).toEqual([
      'slot:root:0', 'slot:root:1',
      'slot:root/1/body:0',
      'slot:root/1/body/0/then:0', 'slot:root/1/body/0/then:1',
      'slot:root/1/body/0/else:0',
      'slot:root/1/body:1',
      'slot:root:2',
    ]);
  });

  it('opens one card to show its fields, which pushes what follows down', () => {
    const flow = flowOf(CODE);
    const closed = layoutFlow(flow);
    const open = layoutFlow(flow, 'root/0');
    expect(node(closed, stepNodeId('root/0')).height).toBe(HEAD_HEIGHT);
    const grown = node(open, stepNodeId('root/0')).height - HEAD_HEIGHT;
    expect(grown).toBeGreaterThan(0);
    expect(node(open, stepNodeId('root/1')).y - node(closed, stepNodeId('root/1')).y).toBe(grown);
  });

  it('connects Start to End when there are no steps', () => {
    const layout = layoutFlow(flowOf(''));
    expect(layout.edges.map((edge) => `${edge.source}>${edge.target}`)).toEqual(['start>end']);
    expect(layout.slots).toHaveLength(1);
  });
});

describe('keepInView', () => {
  const margins = { top: 16, bottom: 56, side: 16 };
  const view = { width: 400, height: 600 };
  const chart = (width: number, height: number): FlowLayout => ({ nodes: [], edges: [], slots: [], width, height });

  it('scrolls a tall chart like a page, from Start at the top margin to End at the bottom margin', () => {
    const tall = chart(CARD_WIDTH, 2000);
    expect(keepInView({ x: 200, y: 300, zoom: 1 }, tall, view, margins)).toEqual({ x: 200, y: 16, zoom: 1 });
    expect(keepInView({ x: 200, y: -5000, zoom: 1 }, tall, view, margins).y).toBe(600 - 56 - 2000);
    expect(keepInView({ x: 200, y: -500, zoom: 1 }, tall, view, margins).y).toBe(-500);
    expect(keepInView({ x: 200, y: -5000, zoom: 0.5 }, tall, view, margins).y).toBe(600 - 56 - 1000);
  });

  it('keeps a chart that fits at the top, and one that fits across centred', () => {
    const short = chart(CARD_WIDTH, 300);
    expect(keepInView({ x: -900, y: -900, zoom: 1 }, short, view, margins)).toEqual({ x: 200, y: 16, zoom: 1 });
    expect(keepInView({ x: 900, y: 900, zoom: 1 }, short, view, margins)).toEqual({ x: 200, y: 16, zoom: 1 });
  });

  it('pans a chart wider than the view no further than its sides', () => {
    const wide = chart(600, 300);
    expect(keepInView({ x: 900, y: 16, zoom: 1 }, wide, view, margins).x).toBe(16 + 300);
    expect(keepInView({ x: -900, y: 16, zoom: 1 }, wide, view, margins).x).toBe(400 - 16 - 300);
    expect(keepInView({ x: 150, y: 16, zoom: 1 }, wide, view, margins).x).toBe(150);
  });

  it('gives React Flow an extent whose corners the view reaches at the ends of the range', () => {
    const layout = chart(600, 2000);
    const zoom = 0.8;
    const { x, y } = panRange(layout, view, zoom, margins);
    const [[left, top], [right, bottom]] = panExtent(layout, view, zoom, margins);
    // At the largest translation the view's top-left is the extent's; at the smallest, its bottom-right is.
    expect([-x[1] / zoom, -y[1] / zoom]).toEqual([left, top]);
    expect([(view.width - x[0]) / zoom, (view.height - y[0]) / zoom]).toEqual([right, bottom]);
    expect(right - left).toBeGreaterThanOrEqual(view.width / zoom);
    expect(bottom - top).toBeGreaterThanOrEqual(view.height / zoom);
  });
});

describe('nearestSlot', () => {
  it('finds the closest slot a step can move to, skipping its own and those inside it', () => {
    const flow = flowOf(CODE);
    const layout = layoutFlow(flow);
    const at = (id: string) => layout.slots.find((target) => slotNodeId(target.slot) === id)!;
    const end = at('slot:root:2');
    expect(nearestSlot(flow, layout, ['root/0'], end)?.nodeId).toBe('slot:root:2');
    expect(nearestSlot(flow, layout, ['root/0'], at('slot:root:1'))?.nodeId).not.toBe('slot:root:1');
    const inside = at('slot:root/1/body:0');
    expect(nearestSlot(flow, layout, ['root/1'], inside)?.nodeId ?? '').not.toMatch(/^slot:root\/1\//);
    expect(nearestSlot(flow, layout, ['root/0'], { x: 5000, y: 5000 })).toBeUndefined();
  });
});
