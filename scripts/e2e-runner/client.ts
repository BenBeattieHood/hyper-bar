/**
 * Runs e2e specs from inside the agent sandbox by queueing a request for the
 * trusted runner (runner.ts), then streaming its log and exiting with its code.
 *
 * Specs and --extension are relative to the selected workspace. Hyper's package
 * command defaults to Hyper; Auto supplies --project auto. Without --extension
 * the client builds into a unique workspace output folder and removes it afterwards.
 *
 *   node scripts/e2e-runner/client.ts [--project hyper|auto] [specs...] [-g <grep>] [--grep-invert <grep>]
 *     [--repeat-each <n>] [-j|--workers <n>] [--extension output/<dir>]
 */
import { spawnSync } from 'node:child_process';
import { randomBytes, createHash } from 'node:crypto';
import {
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readdirSync,
  readFileSync,
  readSync,
  realpathSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  HEARTBEAT_INTERVAL_MS,
  PROJECTS,
  QUEUE_DIR,
  RUNNER_SOURCE,
  installedRunner,
  parseRequest,
  runnerHome,
  stateDirFor,
  type E2eHeartbeat,
  type E2eProject,
  type E2eRequest,
  type E2eResult,
} from './runner.ts';

const POLL_INTERVAL_MS = 250;
const PICKUP_TIMEOUT_MS = 15_000;
const STALE_AFTER_MS = HEARTBEAT_INTERVAL_MS * 5;
/** Per-run builds live in output/ under this prefix, so a later run can prune ones left behind. */
const RUN_BUILD_PREFIX = 'e2e-run-';
const STALE_RUN_BUILD_MS = 24 * 60 * 60 * 1000;

const VALUE_FLAGS: Record<string, keyof E2eRequest> = {
  '--project': 'project',
  '-g': 'grep',
  '--grep': 'grep',
  '--grep-invert': 'grepInvert',
  '--repeat-each': 'repeatEach',
  '-j': 'workers',
  '--workers': 'workers',
  '--extension': 'extensionDir',
};
const NUMERIC_FIELDS = new Set<keyof E2eRequest>(['repeatEach', 'workers']);

/** Turns Playwright-style arguments into a request; throws on anything the runner would not accept. */
export function requestFromArgs(argv: string[], id: string): E2eRequest {
  const fields: Record<string, unknown> = { id, specs: [] };
  for (let index = 0; index < argv.length; index++) {
    const arg = argv[index]!;
    const [flag, inline] = arg.startsWith('--') && arg.includes('=')
      ? [arg.slice(0, arg.indexOf('=')), arg.slice(arg.indexOf('=') + 1)]
      : [arg, undefined];
    const field = VALUE_FLAGS[flag];
    if (field !== undefined) {
      const value = inline ?? argv[++index];
      if (value === undefined) throw new Error(`${flag} needs a value`);
      fields[field] = NUMERIC_FIELDS.has(field)
        ? Number(value)
        : field === 'extensionDir' ? value.replaceAll('\\', '/').replace(/\/$/, '') : value;
    } else if (arg.startsWith('-')) {
      throw new Error(`Unsupported option ${arg}. Supported: ${Object.keys(VALUE_FLAGS).join(', ')}`);
    } else {
      (fields.specs as string[]).push(arg.replaceAll('\\', '/').replace(/^\.\//, ''));
    }
  }
  return parseRequest(fields);
}

/** Resolves after `ms` milliseconds. */
const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** Parses a runner-written JSON file; undefined while it is missing or half written. */
function readJson<Value>(path: string): Value | undefined {
  try {
    return JSON.parse(readFileSync(path, 'utf8')) as Value;
  } catch {
    return undefined;
  }
}

/** True while the runner for this checkout has written a heartbeat recently. */
function runnerIsAlive(stateDir: string): boolean {
  const heartbeat = readJson<E2eHeartbeat>(join(stateDir, 'heartbeat.json'));
  return heartbeat !== undefined && Date.now() - heartbeat.beatAt < STALE_AFTER_MS;
}

/**
 * Whether the runner has stopped, judged over this client's own waiting: the
 * heartbeat must stay stale for STALE_AFTER_MS of monotonic time, which does not
 * advance while the machine sleeps. A single stale read is not enough, since
 * after a sleep this client can wake before the runner writes its next beat.
 */
function runnerStopWatch(stateDir: string): () => boolean {
  let staleSince: number | undefined;
  return () => {
    if (runnerIsAlive(stateDir)) {
      staleSince = undefined;
      return false;
    }
    staleSince ??= performance.now();
    return performance.now() - staleSince >= STALE_AFTER_MS;
  };
}

/** Tells the agent how the user installs and starts the runner, then exits with code 3. */
function explainMissingRunner(repo: string): never {
  const runner = installedRunner();
  console.error([
    'The Hyper e2e runner is not running.',
    'E2e tests run in a locked-down container started by a trusted runner outside the agent sandbox.',
    'Ask the user to start it in their own terminal and leave it running:',
    ...(existsSync(runner) ? [] : ['  (first install it as "End-to-end tests for coding agents" in README.md describes)']),
    `  node "${runner}" --repo "${repo}"`,
  ].join('\n'));
  process.exit(3);
}

/** Warns when the running runner's version differs from the checkout's runner.ts. */
function warnIfRunnerIsOutdated(repo: string, stateDir: string): void {
  const heartbeat = readJson<E2eHeartbeat>(join(stateDir, 'heartbeat.json'));
  const source = createHash('sha256').update(readFileSync(join(repo, RUNNER_SOURCE))).digest('hex');
  if (heartbeat && heartbeat.runnerHash !== source) {
    console.error(`[hyper-e2e] The installed runner differs from ${RUNNER_SOURCE}; ask the user to review `
      + `and install the change with: node "${installedRunner()}" update --repo "${repo}"`);
  }
}

/**
 * The runner trusts ~/.hyper-e2e, so code that can write it could tamper with the
 * runner. Inside an agent sandbox it must be read-only; say so loudly when it is not.
 */
function warnIfRunnerHomeIsWritable(): void {
  const probe = join(runnerHome(), `.write-probe-${process.pid}`);
  try {
    writeFileSync(probe, '', { flag: 'wx' });
  } catch {
    return;
  }
  rmSync(probe, { force: true });
  console.error([
    `[hyper-e2e] SECURITY WARNING: ${runnerHome()} is writable from this process.`,
    '[hyper-e2e] That is expected in your own terminal, but an agent sandbox must not be able to write it,',
    '[hyper-e2e] or agent code could tamper with the trusted runner. Revoke that write permission.',
  ].join('\n'));
}

/** Copies new bytes of the job log to stdout, returning the new offset. */
function pump(path: string, offset: number): number {
  let descriptor: number;
  try {
    descriptor = openSync(path, 'r');
  } catch {
    return offset;
  }
  try {
    const buffer = Buffer.alloc(64 * 1024);
    for (;;) {
      const count = readSync(descriptor, buffer, 0, buffer.length, offset);
      if (count === 0) return offset;
      process.stdout.write(buffer.subarray(0, count));
      offset += count;
    }
  } finally {
    closeSync(descriptor);
  }
}

/** Removes per-run builds that a client stopped before it could clean up. */
function pruneStaleRunBuilds(outputDir: string): void {
  let names: string[];
  try {
    names = readdirSync(outputDir);
  } catch {
    return;
  }
  for (const name of names) {
    if (!name.startsWith(RUN_BUILD_PREFIX)) continue;
    const path = join(outputDir, name);
    try {
      if (Date.now() - statSync(path).mtimeMs > STALE_RUN_BUILD_MS) rmSync(path, { recursive: true, force: true });
    } catch {
      // Another client may be removing it at the same time.
    }
  }
}

/** Builds the extension into output/<name> for this run alone, resolving to the build's exit code. */
function buildForRun(projectDir: string, name: string, project: E2eProject): number {
  const environment = Object.fromEntries(
    Object.entries(PROJECTS[project].buildEnvironment).map(([key, value]) => [key, value || name]),
  );
  const build = spawnSync('pnpm', ['run', 'build:e2e', '--silent'], {
    cwd: projectDir,
    stdio: 'inherit',
    env: { ...process.env, ...environment },
  });
  return build.status ?? 1;
}

/**
 * Queues one request, streams its job log and resolves to the job's exit code.
 * Without --extension it first builds into a folder of its own, since the
 * container loads the live checkout and another agent's run would otherwise
 * rebuild the shared output/chrome-mv3-e2e under this one's browser.
 */
async function main(argv: string[]): Promise<number> {
  // The queue lives at the checkout root, whichever workspace pnpm ran this from.
  const repo = realpathSync(fileURLToPath(new URL('../..', import.meta.url)));
  const id = `${Date.now()}-${randomBytes(4).toString('hex')}`;
  let request: E2eRequest;
  try {
    request = requestFromArgs(argv, id);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    return 2;
  }
  warnIfRunnerHomeIsWritable();
  if (!existsSync(join(runnerHome(), 'repos'))) explainMissingRunner(repo);
  const stateDir = stateDirFor(repo);
  if (!runnerIsAlive(stateDir)) explainMissingRunner(repo);
  warnIfRunnerIsOutdated(repo, stateDir);

  if (request.extensionDir !== undefined) return runJob(repo, stateDir, request);
  const projectDir = join(repo, PROJECTS[request.project].directory);
  const buildName = `${RUN_BUILD_PREFIX}${id}`;
  const buildDir = join(projectDir, 'output', buildName);
  pruneStaleRunBuilds(join(projectDir, 'output'));
  try {
    const status = buildForRun(projectDir, buildName, request.project);
    if (status !== 0) return status;
    return await runJob(repo, stateDir, { ...request, extensionDir: `output/${buildName}` });
  } finally {
    rmSync(buildDir, { recursive: true, force: true });
  }
}

/** Hands a parsed request to the runner, streams its job log and resolves to the job's exit code. */
async function runJob(repo: string, stateDir: string, request: E2eRequest): Promise<number> {
  const { id } = request;
  const requestsDir = join(repo, QUEUE_DIR, 'requests');
  const cancelDir = join(repo, QUEUE_DIR, 'cancel');
  const requestPath = join(requestsDir, `${id}.json`);
  const cancelPath = join(cancelDir, id);
  mkdirSync(requestsDir, { recursive: true });
  mkdirSync(cancelDir, { recursive: true });
  const pending = join(requestsDir, `.${id}.pending`);
  writeFileSync(pending, JSON.stringify(request));
  renameSync(pending, requestPath);

  let interrupted = false;
  process.on('SIGINT', () => {
    if (interrupted) process.exit(130);
    interrupted = true;
    console.error('\n[hyper-e2e] Cancelling; press Ctrl+C again to stop waiting');
    writeFileSync(cancelPath, '');
  });

  const jobDir = join(stateDir, 'jobs', id);
  const queuedAt = Date.now();
  let toldWaiting = false;
  const runnerStopped = runnerStopWatch(stateDir);
  while (!existsSync(jobDir)) {
    if (runnerStopped()) {
      rmSync(requestPath, { force: true });
      explainMissingRunner(repo);
    }
    if (!toldWaiting && Date.now() - queuedAt > PICKUP_TIMEOUT_MS) {
      toldWaiting = true;
      console.error('[hyper-e2e] Waiting for the runner to finish an earlier job');
    }
    await sleep(POLL_INTERVAL_MS);
  }
  rmSync(requestPath, { force: true });

  const logPath = join(jobDir, 'output.log');
  const resultPath = join(jobDir, 'result.json');
  let offset = 0;
  for (;;) {
    offset = pump(logPath, offset);
    const result = readJson<E2eResult>(resultPath);
    if (result) {
      pump(logPath, offset);
      rmSync(cancelPath, { force: true });
      console.log(`[hyper-e2e] Artifacts: ${join(jobDir, 'test-results')}`);
      return result.exitCode;
    }
    if (runnerStopped()) {
      console.error('[hyper-e2e] The runner stopped before the job finished');
      return 3;
    }
    if (!existsSync(jobDir)) {
      console.error('[hyper-e2e] The job folder was removed before its result could be read');
      return 3;
    }
    await sleep(POLL_INTERVAL_MS);
  }
}

if (import.meta.main) process.exit(await main(process.argv.slice(2)));
