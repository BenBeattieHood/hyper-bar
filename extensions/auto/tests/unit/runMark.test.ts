import { describe, expect, it } from 'vitest';
import type { Automation, Draft, RunState } from '../../entrypoints/lib/model';
import { draftRun } from '../../entrypoints/sidepanel/lib/runMark';

const ran = "await page.goto('https://example.com');\nawait page.click('#missing');";
const automation = { id: 'a', code: ran } as Automation;
const draftOf = (code: string) => ({ automationId: 'a', code }) as Draft;
const modelWith = (run: RunState) => ({ automations: [automation], runs: { a: run } });

describe('draftRun', () => {
  it('marks the line a run failed on while the code is the code that ran', () => {
    expect(draftRun(modelWith({ status: 'failed', line: 2 }), draftOf(ran)).runMark).toEqual({ line: 2, state: 'failed' });
  });

  it('drops the failed mark once the code is edited, since the line may now be another', () => {
    const edited = draftRun(modelWith({ status: 'failed', line: 2 }), draftOf(`// first\n${ran}`));
    expect(edited.runMark).toBeUndefined();
    expect(edited.run?.status).toBe('failed');
  });

  it('marks where a run is and whether it is paused', () => {
    const paused = { status: 'running', line: 1, paused: { variables: [] } } as RunState;
    expect(draftRun(modelWith(paused), draftOf(ran)).runMark).toEqual({ line: 1, state: 'paused' });
  });
});
