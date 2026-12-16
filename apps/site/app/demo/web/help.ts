import { parseHelpPageHash, type HelpTopicId } from 'hyper-sidebar/help/topics';

/**
 * The help topic, and section, a demo tab's address opens, read from its hash
 * as the extension's help page reads it, or undefined for any other address.
 * The demo serves Hyper's pages under /hyper/, as demo.worker.ts tells its background.
 */
export function demoHelpTarget(url: string): { section?: string; topic: HelpTopicId } | undefined {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return undefined;
  }
  if (parsed.origin !== location.origin || parsed.pathname !== '/hyper/help.html') return undefined;
  return parseHelpPageHash(parsed.hash);
}
