import {
  Handle,
  Panel,
  PanOnScrollMode,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useNodesState,
  useReactFlow,
  useViewportStore,
  type CoordinateExtent,
  type Edge,
  type Node,
  type NodeProps,
  type NodeTypes,
  type Viewport,
} from '@xyflow/react';
import '@xyflow/react/dist/base.css';
import {
  AppWindow,
  CircleCheck,
  CodeXml,
  FileInput,
  FileOutput,
  Globe,
  Hourglass,
  Keyboard,
  ListChecks,
  MousePointerClick,
  Pause,
  Plus,
  Pointer,
  Repeat,
  ScanText,
  Split,
  SquareCheck,
  StickyNote,
  TextCursorInput,
  Trash,
  Upload,
  Variable,
  X,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react';
import {
  moveSteps,
  parseFlow,
  recordSlot,
  slotRecordLine,
  stepTemplates,
  switchable,
  wrappable,
  type Flow,
  type Slot,
  type Step,
  type StepField,
  type StepIcon,
  type StepSwitch,
  type StepTemplate,
  type StepWrapper,
  type TextPart,
} from '../../lib/flow';
import type { FlowIntent } from '../../lib/intents';
import type { InputFile } from '../../lib/model';
import {
  fieldLines,
  keepInView,
  layoutFlow,
  nearestSlot,
  opens,
  panExtent,
  slotNodeId,
  stepIdOfNode,
  stepNodeId,
  type ChartViewport,
  type FlowLayout,
  type FlowNodeLayout,
  type ViewMargins,
} from '../lib/flowLayout';
import type { RunMark } from '../lib/runMark';
import { SegmentedSwitch, type SwitchOption } from './SegmentedSwitch';
import { VariableTextInput } from './VariableTextInput';

const ICONS: Record<StepIcon, LucideIcon> = {
  click: MousePointerClick,
  fill: TextCursorInput,
  press: Keyboard,
  goto: Globe,
  check: SquareCheck,
  select: ListChecks,
  hover: Pointer,
  upload: Upload,
  wait: Hourglass,
  page: AppWindow,
  action: Zap,
  expect: CircleCheck,
  readInput: FileInput,
  writeOutput: FileOutput,
  variable: Variable,
  save: ScanText,
  loop: Repeat,
  branch: Split,
  note: StickyNote,
  code: CodeXml,
};

/** The space above Start when the chart first shows. */
const TOP_MARGIN = 16;
/** The space a revealed step keeps from the bottom edge, clear of the selection toolbar. */
const BOTTOM_MARGIN = 56;
/** How far a chart wider than the view can pan past its sides. */
const SIDE_MARGIN = 16;
const MARGINS: ViewMargins = { top: TOP_MARGIN, bottom: BOTTOM_MARGIN, side: SIDE_MARGIN };
const UNBOUNDED: CoordinateExtent = [[-Infinity, -Infinity], [Infinity, Infinity]];

interface FlowchartViewProps {
  /** The draft's code, as the model has it, which the chart shows. */
  code: string;
  inputFiles: readonly InputFile[];
  /** Whether the draft records, when slots move the record point instead of adding steps. */
  recording: boolean;
  recordAt?: number;
  /** Shows the steps without letting the user change them, as while they run. */
  readOnly?: boolean;
  /** The lines a run pauses before; a step with one on its first line shows a dot. */
  breakpoints: readonly number[];
  /** The line a run is on or failed on, whose step is marked and kept in view. */
  runMark?: RunMark;
  onToggleBreakpoint(line: number): void;
  /** Sends a chart edit to the model, which rejects with why it cannot be made. */
  onEdit(intent: FlowIntent): Promise<void>;
  onUndo(): void;
  onRedo(): void;
  /** A step was chosen; the editor's cursor follows it. */
  onSelectLine(line: number): void;
  onRecordAt(line: number): void;
  /** Goes back to the code at a line. */
  onShowCode(line: number): void;
}

/** What the chart's nodes do, shared so node data stays plain. */
interface ChartActions {
  recording: boolean;
  readOnly: boolean;
  toggleBreakpoint(line: number): void;
  /** Writes a step's field, resolving with why it cannot: a name that clashes, or code that would not parse. */
  commitField(step: Step, index: number, value: string | TextPart[]): Promise<string | undefined>;
  /** Switches a click to saving a variable or back, or shows why it cannot. */
  switchStep(step: Step, to: StepSwitch): void;
  showCode(line: number): void;
  pickSlot(slot: Slot): void;
}

const ChartContext = createContext<ChartActions | null>(null);

/** The chart's actions, for its nodes. */
function useChart(): ChartActions {
  const actions = useContext(ChartContext);
  if (!actions) throw new Error('Flowchart nodes render inside FlowchartView.');
  return actions;
}

type StepNodeData = {
  layout: FlowNodeLayout;
  open: boolean;
  selected: boolean;
  dragging: boolean;
  breakpoint: boolean;
  run?: RunMark['state'];
};
type SlotNodeData = { layout: FlowNodeLayout; record: boolean; target: boolean; picked: boolean; hidden: boolean };
type TerminalNodeData = { layout: FlowNodeLayout };
type ChartNode =
  | Node<StepNodeData, 'step'>
  | Node<StepNodeData, 'frame'>
  | Node<SlotNodeData, 'slot'>
  | Node<TerminalNodeData, 'terminal'>;

interface Selection {
  ids: string[];
}

/** The flowchart of the editor's code: a node per step, edited in place, by dragging, or from the slots between. */
export function FlowchartView(props: FlowchartViewProps) {
  return (
    <ReactFlowProvider>
      <Flowchart {...props} />
    </ReactFlowProvider>
  );
}

/** The chart of `code`: parses it, lays it out and turns selection, dragging, keys and field edits into intents. */
function Flowchart({
  code,
  inputFiles,
  recording,
  recordAt,
  readOnly = false,
  breakpoints,
  runMark,
  onToggleBreakpoint,
  onEdit,
  onUndo,
  onRedo,
  onSelectLine,
  onRecordAt,
  onShowCode,
}: FlowchartViewProps) {
  const parsed = useMemo(() => parseFlow(code, { inputFiles }), [code, inputFiles]);
  // While the code does not parse, the chart keeps showing the last code that did.
  const lastFlowRef = useRef<Flow | undefined>(undefined);
  if (parsed.ok) lastFlowRef.current = parsed.flow;
  const flow = parsed.ok ? parsed.flow : undefined;

  const [selection, setSelection] = useState<Selection>({ ids: [] });
  const [pickedSlot, setPickedSlot] = useState<Slot>();
  const [dropSlot, setDropSlot] = useState<Slot>();
  const [draggingId, setDraggingId] = useState<string>();
  /** Why the last chart edit could not be made, until the code changes or it is dismissed. */
  const [problem, setProblem] = useState<string>();
  useEffect(() => setProblem(undefined), [code]);
  const dragIdsRef = useRef<string[]>([]);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const reactFlow = useReactFlow<ChartNode, Edge>();

  const selected = useMemo(() => selection.ids.filter((id) => flow?.steps.has(id)), [selection, flow]);
  const openId = !readOnly && selected.length === 1 && flow && opens(flow.steps.get(selected[0]!)!) ? selected[0] : undefined;
  const runStepId = useMemo(() => (flow && runMark ? stepAtLine(flow, runMark.line)?.id : undefined), [flow, runMark]);
  const layout = useMemo(() => (flow ? layoutFlow(flow, openId) : undefined), [flow, openId]);
  const recordTarget = useMemo(() => (flow && recording ? recordSlot(flow, recordAt) : undefined), [flow, recording, recordAt]);

  const builtNodes = useMemo(
    () => (layout
      ? chartNodes(layout, { selected, openId, recordTarget, pickedSlot, readOnly, breakpoints, runStepId, runState: runMark?.state })
      : []),
    [layout, selected, openId, recordTarget, pickedSlot, readOnly, breakpoints, runStepId, runMark?.state],
  );
  const edges = useMemo(() => (layout ? chartEdges(layout) : []), [layout]);
  const builtNodesRef = useRef(builtNodes);
  builtNodesRef.current = builtNodes;
  const [nodes, setNodes, onNodesChange] = useNodesState<ChartNode>(builtNodes);
  useEffect(() => setNodes(builtNodes), [builtNodes, setNodes]);
  // A drag marks nodes in place, since rebuilding them would put the dragged node back where it started.
  useEffect(() => setNodes((current) => markDrag(current, draggingId, dropSlot)), [draggingId, dropSlot, setNodes]);

  useCenterOnResize(wrapperRef);
  const inView = useKeepInView(layout);
  // The step a run is on stays in view unless the user chose another.
  useReveal(wrapperRef, layout, selected.length === 1 ? selected[0] : selected.length === 0 ? runStepId : undefined, inView.bound);

  /** Sends a chart edit and then selects `selectIds`; resolves with why the model refused it. */
  const edit = useCallback(async (intent: FlowIntent, selectIds: string[] = []): Promise<string | undefined> => {
    try {
      await onEdit(intent);
    } catch (error) {
      return error instanceof Error ? error.message : String(error);
    }
    setSelection({ ids: selectIds });
    return undefined;
  }, [onEdit]);

  /** Sends a chart edit whose refusal shows in the banner. */
  const editOrExplain = (intent: FlowIntent, selectIds?: string[]) => edit(intent, selectIds).then((refused) => {
    if (refused) setProblem(refused);
    return refused;
  });

  const actions = useMemo<ChartActions>(() => ({
    recording,
    readOnly,
    toggleBreakpoint: onToggleBreakpoint,
    async commitField(step, index, value) {
      const field = step.fields[index];
      if (!field || (typeof value === 'string' ? value === field.value : JSON.stringify(value) === JSON.stringify(field.parts))) return undefined;
      try {
        await onEdit({ kind: 'draft.setStepField', base: code, stepId: step.id, field: index, value });
        return undefined;
      } catch (error) {
        return error instanceof Error ? error.message : String(error);
      }
    },
    switchStep(step, to) {
      void edit({ kind: 'draft.switchStep', base: code, stepId: step.id, to }, [step.id]).then((refused) => {
        if (refused) setProblem(refused);
      });
    },
    showCode: onShowCode,
    pickSlot(slot) {
      if (!flow) return;
      if (recording) onRecordAt(slotRecordLine(flow, slot));
      else setPickedSlot((current) => (current && slotNodeId(current) === slotNodeId(slot) ? undefined : slot));
    },
  }), [recording, readOnly, onToggleBreakpoint, code, onEdit, onShowCode, onRecordAt, flow, edit]);

  const select = (stepId: string, add: boolean) => {
    const step = flow?.steps.get(stepId);
    if (!step) return;
    setPickedSlot(undefined);
    setSelection(({ ids }) => {
      if (!add) return { ids: [stepId] };
      return { ids: ids.includes(stepId) ? ids.filter((id) => id !== stepId) : [...ids, stepId] };
    });
    if (!add) onSelectLine(step.endLine);
  };

  const insert = (template: StepTemplate) => {
    if (!flow || !pickedSlot) return;
    const { listId, index } = pickedSlot;
    void editOrExplain({ kind: 'draft.insertStep', base: code, listId, index, templateId: template.id }, [`${listId}/${index}`]);
    setPickedSlot(undefined);
  };

  const wrap = (wrapper: StepWrapper) => {
    if (!flow) return;
    const steps = wrappable(flow, selected);
    if (steps) void editOrExplain({ kind: 'draft.wrapSteps', base: code, stepIds: selected, wrapper }, [steps[0]!.id]);
  };

  const remove = () => {
    if (flow && selected.length > 0) void editOrExplain({ kind: 'draft.deleteSteps', base: code, stepIds: selected });
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement;
    if (target.closest('input, textarea, select') || target.isContentEditable) return;
    const mod = event.metaKey || event.ctrlKey;
    if (readOnly) {
      if (event.key === 'Escape') setSelection({ ids: [] });
    } else if (mod && event.key.toLowerCase() === 'z') {
      event.preventDefault();
      if (event.shiftKey) onRedo();
      else onUndo();
    } else if (mod && event.key.toLowerCase() === 'y') {
      event.preventDefault();
      onRedo();
    } else if ((event.key === 'Delete' || event.key === 'Backspace') && selected.length > 0) {
      event.preventDefault();
      remove();
    } else if (event.key === 'Escape') {
      setSelection({ ids: [] });
      setPickedSlot(undefined);
    }
  };

  /** The dragged node's centre in chart coordinates. */
  const dragCentre = (nodeId: string) => {
    const internal = reactFlow.getInternalNode(nodeId);
    if (!internal) return undefined;
    const { x, y } = internal.internals.positionAbsolute;
    return { x: x + (internal.measured.width ?? 0) / 2, y: y + Math.min(internal.measured.height ?? 0, 48) / 2 };
  };

  if (!parsed.ok && !lastFlowRef.current) {
    return (
      <div className="flowchart is-error" role="status">
        <p className="flowchart-error">{`Line ${parsed.line} does not parse: ${parsed.message}`}</p>
        <button className="button is-small" type="button" onClick={() => onShowCode(parsed.line)}>Show code</button>
      </div>
    );
  }

  const templates = pickedSlot && flow ? stepTemplates(flow, inputFiles) : [];
  const canWrap = flow ? wrappable(flow, selected) !== undefined : false;

  return (
    <ChartContext.Provider value={actions}>
      <div
        ref={wrapperRef}
        className={`flowchart${recording ? ' is-recording' : ''}${readOnly ? ' is-read-only' : ''}`}
        tabIndex={0}
        aria-label="Flowchart"
        onKeyDown={onKeyDown}
      >
        <ReactFlow<ChartNode, Edge>
          nodes={nodes}
          edges={edges}
          nodeTypes={NODE_TYPES}
          onNodesChange={onNodesChange}
          nodesConnectable={false}
          nodesFocusable={false}
          edgesFocusable={false}
          elementsSelectable={false}
          deleteKeyCode={null}
          selectionKeyCode={null}
          multiSelectionKeyCode={null}
          panOnScroll
          panOnScrollMode={PanOnScrollMode.Vertical}
          zoomOnScroll={false}
          zoomOnDoubleClick={false}
          minZoom={0.4}
          maxZoom={1.5}
          nodeDragThreshold={4}
          defaultViewport={{ x: 0, y: TOP_MARGIN, zoom: 1 }}
          translateExtent={inView.translateExtent}
          onMoveStart={inView.onMove}
          onMove={inView.onMove}
          proOptions={{ hideAttribution: true }}
          onNodeClick={(event, node) => {
            // Dragging takes the pointer, so focus moves here by hand for the chart keys to work.
            if (!(event.target as HTMLElement).closest('input, textarea, button, [contenteditable]')) wrapperRef.current?.focus({ preventScroll: true });
            const stepId = stepIdOfNode(node.id);
            if (stepId) select(stepId, event.shiftKey || event.metaKey || event.ctrlKey);
          }}
          onPaneClick={() => {
            setSelection({ ids: [] });
            setPickedSlot(undefined);
          }}
          onNodeDragStart={(_, node) => {
            const stepId = stepIdOfNode(node.id);
            if (!stepId) return;
            dragIdsRef.current = selected.includes(stepId) ? selected : [stepId];
            setDraggingId(stepId);
            setPickedSlot(undefined);
          }}
          onNodeDrag={(_, node) => {
            const centre = dragCentre(node.id);
            if (!flow || !layout || !centre) return;
            const target = nearestSlot(flow, layout, dragIdsRef.current, centre);
            setDropSlot((current) => (current && target && slotNodeId(current) === target.nodeId ? current : target?.slot));
          }}
          onNodeDragStop={() => {
            const target = dropSlot;
            setDropSlot(undefined);
            setDraggingId(undefined);
            const stepIds = dragIdsRef.current;
            // A drop that moves nothing, or a move the model refuses, puts the nodes back; a move redraws them from the new code.
            if (!flow || !target || moveSteps(flow, stepIds, target) === undefined) {
              setNodes(builtNodes);
              return;
            }
            void editOrExplain({ kind: 'draft.moveSteps', base: code, stepIds, listId: target.listId, index: target.index }).then((refused) => {
              if (refused) setNodes(builtNodesRef.current);
            });
          }}
        >
          {!parsed.ok && (
            <Panel position="top-center" className="flowchart-banner" role="status">
              <span>{`Line ${parsed.line} does not parse, so the chart shows the code before it changed.`}</span>
              <button className="text-button" type="button" onClick={() => onShowCode(parsed.line)}>Show code</button>
            </Panel>
          )}
          {parsed.ok && problem && (
            <Panel position="top-center" className="flowchart-banner" role="alert">
              <span>{problem}</span>
              <button className="icon-button is-small is-quiet" type="button" aria-label="Dismiss" title="Dismiss" onClick={() => setProblem(undefined)}>
                <X size={14} strokeWidth={2} />
              </button>
            </Panel>
          )}
          {parsed.ok && !readOnly && selected.length > 0 && !pickedSlot && (
            <Panel position="bottom-center" className="flowchart-toolbar" aria-label="Selected steps">
              <span className="flowchart-count">{selected.length === 1 ? '1 step' : `${selected.length} steps`}</span>
              <button className="flowchart-tool" type="button" disabled={!canWrap} title="Repeat the selected steps" onClick={() => wrap('loop')}>
                <Repeat size={14} strokeWidth={2} aria-hidden="true" />
                Loop
              </button>
              <button className="flowchart-tool" type="button" disabled={!canWrap} title="Run the selected steps only if a condition holds" onClick={() => wrap('if')}>
                <Split size={14} strokeWidth={2} aria-hidden="true" />
                If
              </button>
              <button className="flowchart-tool is-danger" type="button" title="Delete the selected steps" onClick={remove}>
                <Trash size={14} strokeWidth={2} aria-hidden="true" />
                Delete
              </button>
            </Panel>
          )}
          {pickedSlot && (
            <Panel position="bottom-center" className="flowchart-menu" aria-label="Add a step">
              <div className="flowchart-menu-head">
                <span>Add a step</span>
                <button className="icon-button is-small is-quiet" type="button" aria-label="Close" title="Close" onClick={() => setPickedSlot(undefined)}>
                  <X size={14} strokeWidth={2} />
                </button>
              </div>
              <TemplateMenu templates={templates} onPick={insert} />
            </Panel>
          )}
        </ReactFlow>
      </div>
    </ChartContext.Provider>
  );
}

/** Keeps x = 0, where the chart centres, in the middle of the view as the sidebar resizes. */
function useCenterOnResize(wrapperRef: React.RefObject<HTMLDivElement | null>) {
  const { getViewport, setViewport } = useReactFlow();
  useEffect(() => {
    const wrapper = wrapperRef.current;
    if (!wrapper) return;
    const centre = () => {
      const { y, zoom } = getViewport();
      void setViewport({ x: wrapper.clientWidth / 2, y, zoom });
    };
    centre();
    const observer = new ResizeObserver(centre);
    observer.observe(wrapper);
    return () => observer.disconnect();
  }, [wrapperRef, getViewport, setViewport]);
}

/**
 * Keeps the chart in view however it is scrolled, dragged or zoomed, so its steps can never all be panned away. Each
 * move is pulled back within the chart's bounds, the bounds also stop React Flow's own panning, and a change to the
 * chart or the view pulls a viewport that no longer fits back in.
 */
function useKeepInView(layout: FlowLayout | undefined) {
  const { getViewport, setViewport } = useReactFlow();
  const width = useViewportStore((state) => state.width);
  const height = useViewportStore((state) => state.height);
  const zoom = useViewportStore((state) => state.transform[2]);
  const measured = layout && width > 0 && height > 0 ? layout : undefined;

  /** The viewport nearest `viewport` that keeps the chart in view. */
  const bound = useCallback(
    (viewport: ChartViewport) => (measured ? keepInView(viewport, measured, { width, height }, MARGINS) : viewport),
    [measured, width, height],
  );
  const translateExtent = useMemo(
    () => (measured ? panExtent(measured, { width, height }, zoom, MARGINS) : UNBOUNDED),
    [measured, width, height, zoom],
  );
  const keep = useCallback((viewport: Viewport) => {
    const kept = bound(viewport);
    if (kept.x !== viewport.x || kept.y !== viewport.y) void setViewport(kept);
  }, [bound, setViewport]);
  useEffect(() => keep(getViewport()), [keep, getViewport]);
  const onMove = useCallback((_: unknown, viewport: Viewport) => keep(viewport), [keep]);
  return { bound, translateExtent, onMove };
}

/** Pans the chart so a chosen step, open or not, shows whole, as far as `bound` lets it. */
function useReveal(
  wrapperRef: React.RefObject<HTMLDivElement | null>,
  layout: FlowLayout | undefined,
  stepId: string | undefined,
  bound: (viewport: ChartViewport) => ChartViewport,
) {
  const { getViewport, setViewport } = useReactFlow();
  useEffect(() => {
    const wrapper = wrapperRef.current;
    const nodeId = stepId && stepNodeId(stepId);
    if (!wrapper || !layout || !nodeId) return;
    const byId = new Map(layout.nodes.map((node) => [node.id, node]));
    const node = byId.get(nodeId);
    if (!node) return;
    let top = node.y;
    for (let parent = node.parentId && byId.get(node.parentId); parent; parent = parent.parentId && byId.get(parent.parentId)) top += parent.y;
    // A frame shows its header, which holds its fields.
    const bottom = top + (node.kind === 'frame' ? node.headHeight! : node.height);
    const { x, y, zoom } = getViewport();
    const room = wrapper.clientHeight - BOTTOM_MARGIN;
    let next = y;
    if (bottom * zoom + y > room) next = room - bottom * zoom;
    if (top * zoom + next < TOP_MARGIN) next = TOP_MARGIN - top * zoom;
    next = bound({ x, y: next, zoom }).y;
    if (next !== y) void setViewport({ x, y: next, zoom }, { duration: 160 });
    // `bound` is left out: a change to the view's size or the chart alone should not pan to the step again.
  }, [wrapperRef, layout, stepId, getViewport, setViewport]);
}

interface NodeState {
  selected: string[];
  openId?: string;
  recordTarget?: Slot;
  pickedSlot?: Slot;
  readOnly: boolean;
  breakpoints: readonly number[];
  runStepId?: string;
  runState?: RunMark['state'];
}

/** The innermost step whose lines hold `line`. */
function stepAtLine(flow: Flow, line: number): Step | undefined {
  let found: Step | undefined;
  for (const step of flow.steps.values()) {
    if (step.startLine > line || step.endLine < line) continue;
    if (!found || step.endLine - step.startLine < found.endLine - found.startLine) found = step;
  }
  return found;
}

/** Whether two slots are the same place. */
const sameSlot = (slot: Slot, other: Slot | undefined) => other !== undefined && slotNodeId(slot) === slotNodeId(other);

/** Marks the step being dragged and the slot it would drop into, keeping every node's place. */
function markDrag(nodes: ChartNode[], draggingId: string | undefined, dropSlot: Slot | undefined): ChartNode[] {
  return nodes.map((node): ChartNode => {
    if (node.type === 'slot') {
      const target = sameSlot(node.data.layout.slot!, dropSlot);
      return target === node.data.target ? node : { ...node, data: { ...node.data, target } };
    }
    if (node.type === 'step' || node.type === 'frame') {
      const dragging = node.data.layout.step!.id === draggingId;
      if (dragging === node.data.dragging) return node;
      return { ...node, zIndex: dragging ? 10 : undefined, data: { ...node.data, dragging } } as ChartNode;
    }
    return node;
  });
}

/** React Flow nodes for a layout, with each node's selection, open and drop state. */
function chartNodes(layout: FlowLayout, state: NodeState): ChartNode[] {
  return layout.nodes.map((item): ChartNode => {
    const base = {
      id: item.id,
      position: { x: item.x, y: item.y },
      width: item.width,
      height: item.height,
      parentId: item.parentId,
      style: { width: item.width, height: item.height },
    };
    switch (item.kind) {
      case 'terminal':
        return { ...base, type: 'terminal', draggable: false, data: { layout: item } };
      case 'slot':
        return {
          ...base,
          type: 'slot',
          draggable: false,
          zIndex: 2,
          data: {
            layout: item,
            record: sameSlot(item.slot!, state.recordTarget),
            target: false,
            picked: sameSlot(item.slot!, state.pickedSlot),
            hidden: state.readOnly,
          },
        };
      default: {
        const stepId = item.step!.id;
        return {
          ...base,
          type: item.kind,
          draggable: !state.readOnly,
          data: {
            layout: item,
            open: stepId === state.openId,
            selected: state.selected.includes(stepId),
            dragging: false,
            breakpoint: state.breakpoints.includes(item.step!.startLine),
            run: stepId === state.runStepId ? state.runState : undefined,
          },
        };
      }
    }
  });
}

/** React Flow edges for a layout. */
function chartEdges(layout: FlowLayout): Edge[] {
  return layout.edges.map((edge) => ({
    id: edge.id,
    source: edge.source,
    sourceHandle: edge.sourceHandle ?? null,
    target: edge.target,
    type: 'straight',
    className: 'flow-edge',
  }));
}

/** A step's second line: what it acts on, or the start of its code or note. */
function stepDetail(step: Step): string {
  if (step.detail) return step.detail;
  return step.fields.map((field) => field.value.split('\n')[0]!.trim()).filter(Boolean).join('  ·  ');
}

/** A step's icon, title and summary, beside the dot that sets a breakpoint on its first line; a note never runs, so has none. */
function StepHead({ step, breakpoint }: { step: Step; breakpoint: boolean }) {
  const Icon = ICONS[step.icon];
  const { toggleBreakpoint } = useChart();
  return (
    <div className="flow-card-head">
      {step.kind !== 'note' && <button
        className={`flow-breakpoint nodrag${breakpoint ? ' is-set' : ''}`}
        type="button"
        aria-label={`Breakpoint on line ${step.startLine}`}
        aria-pressed={breakpoint}
        title={breakpoint ? 'Remove the breakpoint' : 'Pause runs before this step'}
        onClick={(event) => {
          event.stopPropagation();
          toggleBreakpoint(step.startLine);
        }}
      >
        <Pause size={12} strokeWidth={2.4} aria-hidden="true" />
      </button>}
      <span className={`flow-card-icon is-${step.kind}`} aria-hidden="true">
        <Icon size={15} strokeWidth={2} />
      </span>
      <span className="flow-card-text">
        <span className="flow-card-title">{step.title}</span>
        <span className={`flow-card-detail${step.kind === 'code' ? ' is-code' : ''}`}>{stepDetail(step)}</span>
      </span>
      <span className="flow-card-line" title={`Line ${step.startLine}`}>{step.startLine}</span>
    </div>
  );
}

/** What a click can switch to, and back. */
function switchOptions(step: Step): SwitchOption<StepSwitch>[] {
  const reads = step.target?.formField ? 'value' : 'text';
  return [
    { value: 'click', label: 'Click', title: 'Click the element', Icon: MousePointerClick },
    { value: 'save', label: 'Save variable', title: `Save the element's ${reads} as a variable later steps can use`, Icon: ScanText },
  ];
}

/** An open step's fields, a click's switch to saving a variable, and for a code step a link to its line in the code. */
function StepFields({ step }: { step: Step }) {
  const { showCode, switchStep: switchTo } = useChart();
  const kind = switchable(step);
  return (
    <div className="flow-fields nodrag nowheel">
      {kind && (
        <SegmentedSwitch className="flow-step-switch" label="Step type" options={switchOptions(step)} value={kind} onChange={(to) => switchTo(step, to)} />
      )}
      {step.fields.map((field, index) => (
        <FieldEditor key={`${field.label}:${field.start}:${field.value}`} step={step} index={index} />
      ))}
      {step.kind === 'code' && (
        <button className="text-button flow-card-show" type="button" onClick={() => showCode(step.startLine)}>
          <CodeXml size={13} strokeWidth={2} aria-hidden="true" />
          Show in code
        </button>
      )}
    </div>
  );
}

/** A step card. */
function StepNode({ data }: NodeProps<Node<StepNodeData, 'step'>>) {
  const step = data.layout.step!;
  return (
    <div
      className={`flow-card${data.selected ? ' is-selected' : ''}${data.open ? ' is-open' : ''}${data.dragging ? ' is-dragging' : ''}${data.run ? ` is-run-${data.run}` : ''}`}
      data-step={step.id}
      aria-label={`${step.title} ${stepDetail(step)}`}
    >
      <Handle className="flow-handle" type="target" position={Position.Top} isConnectable={false} />
      <StepHead step={step} breakpoint={data.breakpoint} />
      {data.open && <StepFields step={step} />}
      <Handle className="flow-handle" type="source" position={Position.Bottom} isConnectable={false} />
    </div>
  );
}

/** A loop or if: a header card with a frame around its lists of steps. */
function FrameNode({ data }: NodeProps<Node<StepNodeData, 'frame'>>) {
  const { layout } = data;
  const step = layout.step!;
  return (
    <div
      className={`flow-frame is-${step.kind}${data.selected ? ' is-selected' : ''}${data.dragging ? ' is-dragging' : ''}`}
      data-step={step.id}
      aria-label={`${step.title} ${stepDetail(step)}`}
    >
      <Handle className="flow-handle" type="target" position={Position.Top} isConnectable={false} />
      <div
        className={`flow-card is-header${data.selected ? ' is-selected' : ''}${data.open ? ' is-open' : ''}${data.run ? ` is-run-${data.run}` : ''}`}
        style={{ height: layout.headHeight }}
      >
        <StepHead step={step} breakpoint={data.breakpoint} />
        {data.open && <StepFields step={step} />}
      </div>
      {layout.bands!.map((band) => (
        <div key={band.handle}>
          {band.label && <span className="flow-band-label" style={{ top: band.top - 20 }}>{band.label}</span>}
          <Handle
            id={band.handle}
            className="flow-handle"
            type="source"
            position={Position.Bottom}
            isConnectable={false}
            style={{ top: band.top, bottom: 'auto' }}
          />
        </div>
      ))}
      <Handle className="flow-handle" type="source" position={Position.Bottom} isConnectable={false} />
    </div>
  );
}

/** A + between steps, which adds a step there or, while recording, records there. */
function SlotNode({ data }: NodeProps<Node<SlotNodeData, 'slot'>>) {
  const { recording, pickSlot } = useChart();
  const slot = data.layout.slot!;
  if (data.hidden) return <span className="flow-slot is-hidden" aria-hidden="true" />;
  const label = recording ? 'Record here' : 'Add a step here';
  return (
    <button
      className={`flow-slot nodrag${data.record ? ' is-record' : ''}${data.target ? ' is-target' : ''}${data.picked ? ' is-picked' : ''}`}
      type="button"
      aria-label={label}
      aria-pressed={recording ? data.record : data.picked}
      title={label}
      onClick={(event) => {
        event.stopPropagation();
        pickSlot(slot);
      }}
    >
      {recording ? <span className="flow-slot-dot" aria-hidden="true" /> : <Plus size={13} strokeWidth={2.4} aria-hidden="true" />}
    </button>
  );
}

/** The Start or End of the chart. */
function TerminalNode({ data }: NodeProps<Node<TerminalNodeData, 'terminal'>>) {
  const start = data.layout.label === 'Start';
  return (
    <div className="flow-terminal">
      {!start && <Handle className="flow-handle" type="target" position={Position.Top} isConnectable={false} />}
      {data.layout.label}
      {start && <Handle className="flow-handle" type="source" position={Position.Bottom} isConnectable={false} />}
    </div>
  );
}

const NODE_TYPES: NodeTypes = {
  step: StepNode,
  frame: FrameNode,
  slot: SlotNode,
  terminal: TerminalNode,
} as NodeTypes;

/** Edits one field in place: Enter or leaving it writes the code, and Escape puts the value back. */
function FieldEditor({ step, index }: { step: Step; index: number }) {
  const { commitField } = useChart();
  const field: StepField = step.fields[index]!;
  const [value, setValue] = useState(field.value);
  const [error, setError] = useState<string>();
  // Escape blurs the field after putting its value back, and that blur must not write the value it replaced.
  const revertedRef = useRef(false);
  const lines = fieldLines(field);
  const commit = () => {
    if (revertedRef.current) {
      revertedRef.current = false;
      return;
    }
    void commitField(step, index, value).then(setError);
  };
  const revert = () => {
    revertedRef.current = true;
    setValue(field.value);
    setError(undefined);
  };
  const common = {
    className: `flow-field-input${field.kind !== 'text' ? ' is-code' : ''}${error ? ' is-invalid' : ''}`,
    value,
    spellCheck: false,
    'aria-label': field.label,
    'aria-invalid': error !== undefined,
    title: error,
    onBlur: commit,
  };
  if (field.parts) {
    return (
      <div className="flow-field">
        <span className="flow-field-label" aria-hidden="true">{field.label}</span>
        <VariableTextInput
          label={field.label}
          parts={field.parts}
          variables={step.variables}
          error={error}
          onCommit={(parts) => void commitField(step, index, parts).then(setError)}
          onRevert={() => setError(undefined)}
        />
      </div>
    );
  }
  return (
    <label className="flow-field">
      <span className="flow-field-label">{field.label}</span>
      {lines > 1 ? (
        <textarea
          {...common}
          rows={lines}
          onChange={(event) => setValue(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              revert();
              event.currentTarget.blur();
            } else if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
              event.currentTarget.blur();
            }
          }}
        />
      ) : (
        <input
          {...common}
          onChange={(event) => setValue(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              revert();
              event.currentTarget.blur();
            } else if (event.key === 'Enter') {
              event.currentTarget.blur();
            }
          }}
        />
      )}
    </label>
  );
}

/** The steps a slot can add, in groups. */
function TemplateMenu({ templates, onPick }: { templates: StepTemplate[]; onPick(template: StepTemplate): void }) {
  const groups = [...new Set(templates.map((template) => template.group))];
  return (
    <div className="flowchart-menu-groups nowheel">
      {groups.map((group) => (
        <section key={group} className="flowchart-menu-group" aria-label={group}>
          <h3>{group}</h3>
          <div className="flowchart-menu-items">
            {templates.filter((template) => template.group === group).map((template) => {
              const Icon = ICONS[template.icon];
              return (
                <button key={template.id} className="flowchart-menu-item" type="button" onClick={() => onPick(template)}>
                  <Icon size={14} strokeWidth={2} aria-hidden="true" />
                  <span>{template.label}</span>
                </button>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
