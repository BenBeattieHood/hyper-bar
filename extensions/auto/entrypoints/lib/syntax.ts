/** Parsing test bodies, which may await and return at their top level, shared by the background and the views. */
import { parse, type ParseResult, type ParserOptions } from '@babel/parser';
import type { File, Node } from '@babel/types';

const PARSER_OPTIONS: ParserOptions = {
  sourceType: 'module',
  plugins: ['typescript'],
  allowAwaitOutsideFunction: true,
  allowReturnOutsideFunction: true,
};

/** Parses a test body. Throws a SyntaxError with a `loc` when it is invalid. */
export function parseBody(body: string): ParseResult<File> {
  return parse(body, PARSER_OPTIONS);
}

/** Calls `visit` on every node of a syntax tree, parents before children. */
export function walk(node: Node, visit: (node: Node, parent?: Node) => void, parent?: Node): void {
  visit(node, parent);
  for (const [key, value] of Object.entries(node)) {
    if (key === 'loc' || key.endsWith('Comments') || key === 'extra') continue;
    for (const child of Array.isArray(value) ? value : [value]) {
      if (typeof child === 'object' && child !== null && typeof (child as Node).type === 'string') walk(child as Node, visit, node);
    }
  }
}

/** The lists of statements a node runs in order: a program's or block's body, and a switch case's consequent. */
export function statementLists(node: Node): Node[][] {
  switch (node.type) {
    case 'Program':
    case 'BlockStatement':
      return [node.body];
    case 'SwitchCase':
      return [node.consequent];
    default:
      return [];
  }
}
