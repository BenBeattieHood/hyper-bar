import * as monaco from 'monaco-editor';
import EditorWorker from 'monaco-editor/editor/editor.worker?worker';
import TypeScriptWorker from 'monaco-editor/language/typescript/ts.worker?worker';
import playwrightTypes from '../../../node_modules/playwright-core/types/types.d.ts?raw';
import playwrightStructs from '../../../node_modules/playwright-core/types/structs.d.ts?raw';
import { INPUT_OUTPUT_DECLARATIONS, inputFileDeclarations } from '../../lib/inputFiles';
import type { InputFile } from '../../lib/model';

export { monaco };

export const LIGHT_THEME = 'auto-light';
export const DARK_THEME = 'auto-dark';

const PACKAGE_ROOT = 'file:///node_modules/@playwright/test';
const INPUT_FILES_PATH = 'file:///node_modules/@types/auto-input-files/index.d.ts';

/**
 * The editor shows only a test's body, so declare the fixtures the test function would give it.
 * A run gives the body `page`, `context`, and `expect`; `browser` is declared so recorded code type-checks, and its calls are
 * reported as lines that cannot run (see `browserCallError`).
 */
const TEST_SCOPE = `
import type { Browser, BrowserContext, Page, expect as playwrightExpect } from '@playwright/test';
declare global {
  const page: Page;
  const browser: Browser;
  const context: BrowserContext;
  const expect: typeof playwrightExpect;
}
`;

/** Types for the Playwright-shaped assertion API implemented by Auto in its extension context. */
const playwrightTestTypes = `
export type { Browser, BrowserContext, Page } from './types';
type Expected = string | RegExp;
interface LocatorAssertions {
  not: LocatorAssertions;
  toBeVisible(): Promise<void>;
  toBeHidden(): Promise<void>;
  toBeEnabled(): Promise<void>;
  toBeDisabled(): Promise<void>;
  toBeChecked(): Promise<void>;
  toHaveText(expected: Expected | Expected[]): Promise<void>;
  toContainText(expected: Expected): Promise<void>;
  toHaveValue(expected: Expected): Promise<void>;
  toHaveCount(expected: number): Promise<void>;
}
interface ValueAssertions {
  not: ValueAssertions;
  toBe(expected: unknown): Promise<void>;
  toEqual(expected: unknown): Promise<void>;
  toBeTruthy(): Promise<void>;
  toBeFalsy(): Promise<void>;
  toHaveTitle(expected: Expected): Promise<void>;
  toHaveURL(expected: Expected): Promise<void>;
}
export declare function expect(actual: unknown): LocatorAssertions & ValueAssertions;
`;

/** Node and protocol types the Playwright declarations mention but a page never uses. */
const ENVIRONMENT_STUBS = `
declare module 'child_process' { export class ChildProcess {} }
declare module 'stream' { export class Readable {} }
declare module 'fs' { export class ReadStream {} }
declare global {
  interface Buffer extends Uint8Array {}
  var Buffer: { from(data: string | ArrayLike<number>, encoding?: string): Buffer };
}
export {};
`;

const PROTOCOL_STUB = `
export namespace Protocol {
  type CommandParameters = Record<string, any>;
  type CommandReturnValues = Record<string, any>;
  type Events = Record<string, any>;
}
`;

let configured = false;

/** Declares the read function of each of the draft's input files, replacing the last draft's. */
export function declareInputFiles(files: readonly InputFile[]): monaco.IDisposable {
  return monaco.typescript.typescriptDefaults.addExtraLib(inputFileDeclarations(files), INPUT_FILES_PATH);
}

/** Sets up workers, Playwright IntelliSense, and themes once per page. */
export function configureMonaco(): typeof monaco {
  if (configured) return monaco;
  configured = true;

  self.MonacoEnvironment = {
    getWorker(_workerId, label) {
      return label === 'typescript' || label === 'javascript' ? new TypeScriptWorker() : new EditorWorker();
    },
  };

  const defaults = monaco.typescript.typescriptDefaults;
  defaults.setCompilerOptions({
    target: monaco.typescript.ScriptTarget.ESNext,
    module: monaco.typescript.ModuleKind.ESNext,
    moduleResolution: monaco.typescript.ModuleResolutionKind.NodeJs,
    lib: ['esnext', 'dom'],
    strict: true,
    allowNonTsExtensions: true,
    noEmit: true,
    skipLibCheck: true,
    types: [],
    // Every body is a module, so top-level await type-checks and editors do not share declarations.
    moduleDetection: 3, // ts.ModuleDetectionKind.Force
  });
  defaults.setDiagnosticsOptions({ noSemanticValidation: false, noSyntaxValidation: false });
  defaults.setEagerModelSync(true);
  defaults.setExtraLibs([
    { filePath: `${PACKAGE_ROOT}/package.json`, content: JSON.stringify({ name: '@playwright/test', types: 'index.d.ts' }) },
    { filePath: `${PACKAGE_ROOT}/index.d.ts`, content: playwrightTestTypes },
    { filePath: `${PACKAGE_ROOT}/types.d.ts`, content: playwrightTypes },
    { filePath: `${PACKAGE_ROOT}/structs.d.ts`, content: playwrightStructs },
    { filePath: `${PACKAGE_ROOT}/protocol.d.ts`, content: PROTOCOL_STUB },
    { filePath: 'file:///node_modules/@types/auto-environment/index.d.ts', content: ENVIRONMENT_STUBS },
    { filePath: 'file:///node_modules/@types/auto-test-scope/index.d.ts', content: TEST_SCOPE },
    { filePath: 'file:///node_modules/@types/auto-input-output/index.d.ts', content: INPUT_OUTPUT_DECLARATIONS },
  ]);

  monaco.editor.defineTheme(LIGHT_THEME, {
    base: 'vs',
    inherit: true,
    rules: [
      { token: 'keyword', foreground: '385f71' },
      { token: 'string', foreground: 'a0524c' },
      { token: 'comment', foreground: '8b969a', fontStyle: 'italic' },
      { token: 'number', foreground: '4f8a6a' },
      { token: 'type', foreground: '5c8497' },
    ],
    colors: {
      'editor.background': '#e8ecee',
      'editor.foreground': '#25292a',
      'editorLineNumber.foreground': '#8b969a',
      'editorLineNumber.activeForeground': '#25292a',
      'editor.lineHighlightBackground': '#dce3e680',
      'editor.lineHighlightBorder': '#00000000',
      'editor.selectionBackground': '#d7e5eb',
      'editor.inactiveSelectionBackground': '#d7e5eb99',
      'editorCursor.foreground': '#467f99',
      'editorIndentGuide.background1': '#2329301a',
      'editorWidget.background': '#f8faf9',
      'editorWidget.border': '#2329303d',
      'editorSuggestWidget.background': '#f8faf9',
      'editorSuggestWidget.border': '#2329303d',
      'editorSuggestWidget.selectedBackground': '#d7e5eb',
      'editorHoverWidget.background': '#f8faf9',
      'editorHoverWidget.border': '#2329303d',
      'focusBorder': '#467f99',
      'scrollbarSlider.background': '#2329302a',
      'scrollbarSlider.hoverBackground': '#2329303d',
    },
  });
  monaco.editor.defineTheme(DARK_THEME, {
    base: 'vs-dark',
    inherit: true,
    rules: [
      { token: 'keyword', foreground: '83afc0' },
      { token: 'string', foreground: 'df8178' },
      { token: 'comment', foreground: '7e8d91', fontStyle: 'italic' },
      { token: 'number', foreground: '7fc29b' },
      { token: 'type', foreground: 'b2d2dd' },
    ],
    colors: {
      'editor.background': '#182125',
      'editor.foreground': '#f0f3f2',
      'editorLineNumber.foreground': '#7e8d91',
      'editorLineNumber.activeForeground': '#f0f3f2',
      'editor.lineHighlightBackground': '#ffffff0a',
      'editor.lineHighlightBorder': '#00000000',
      'editor.selectionBackground': '#5b8c9f55',
      'editor.inactiveSelectionBackground': '#5b8c9f33',
      'editorCursor.foreground': '#8cc1d4',
      'editorIndentGuide.background1': '#f0f5f61a',
      'editorWidget.background': '#242c2f',
      'editorWidget.border': '#f0f5f63d',
      'editorSuggestWidget.background': '#242c2f',
      'editorSuggestWidget.border': '#f0f5f63d',
      'editorSuggestWidget.selectedBackground': '#5b8c9f3d',
      'editorHoverWidget.background': '#242c2f',
      'editorHoverWidget.border': '#f0f5f63d',
      'focusBorder': '#8cc1d4',
      'scrollbarSlider.background': '#f0f5f62a',
      'scrollbarSlider.hoverBackground': '#f0f5f63d',
    },
  });
  return monaco;
}
