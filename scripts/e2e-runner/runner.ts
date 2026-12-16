/**
 * Trusted e2e runner. It runs outside the agent sandbox and executes Playwright
 * inside a locked-down Linux container, so agent-written test code never runs
 * with the user's privileges. See docs/decisions/66-e2e-runs-in-a-container-jail.md.
 *
 * Security rules this file keeps:
 * - It runs only as the installed copy, ~/.hyper-e2e/runner.mts. The user copies
 *   it there with the README's command and reviews that copy, which the agent
 *   cannot change, so the repo copy the agent can edit never runs on the host.
 * - It imports only `node:` modules, so the installed copy runs no repo code.
 * - It only reads from the repo; everything it writes lives under ~/.hyper-e2e,
 *   which the agent sandbox cannot write, so no planted symlink can redirect a
 *   write or a bind mount.
 * - It runs from ~/.hyper-e2e and calls `docker` and `diff` by absolute path,
 *   found on PATH outside the checkout, so an executable planted in the checkout
 *   never runs.
 * - Before and after each job it checks that the checkout is still the folder it
 *   started with, so swapping it for a link cannot mount another host folder
 *   unnoticed. On macOS it asks the user to confirm before serving while Docker
 *   Desktop shares more than the checkout and ~/.hyper-e2e/repos with its VM.
 * - It refuses jobs on a runc with a known mount-race escape, since the agent
 *   controls the checkout the masking mounts are made in.
 * - After each job, links and special files in the artifacts are deleted and the
 *   rest made plain, so a host tool that opens them reads only what was written.
 * - A request is data, never a command line: every field is validated and only
 *   then mapped onto fixed `docker` and `playwright` arguments, with no shell.
 * - Requests select only a fixed workspace (Hyper or Auto); the container sees hidden entries at the checkout root and
 *   that workspace, such as .git and .env, replaced by empty ones, and the workspace must not be a symlink. It mounts the whole checkout
 *   once rather than chosen parts, because Docker follows a symlink at a mount's
 *   source on the host, while symlinks inside a mount resolve in the container.
 * - Repo files it reads are untrusted: no symlinks or hard links, a size cap, and
 *   error messages that never echo their content.
 * - Updating never runs repo code: the installed copy reads the repo's runner.ts
 *   as data, refuses it unless it is plain ASCII, shows its diff and installs
 *   exactly the bytes the user confirmed.
 * - It runs only images pinned below by digest, with a fixed Playwright version
 *   per workspace, so neither a re-pointed tag nor an edited manifest picks what runs,
 *   and it runs them under gVisor when Docker has that runtime.
 * - Agent text it logs is escaped and kept to one short line, so warnings stay in
 *   view, and a job is bounded in time, memory, log size and artifact size, and
 *   runs as a non-root user, so a request can neither fake runner output, fill
 *   the disk nor stop the runner.
 *
 * Usage, after installing as README.md describes:
 *   node ~/.hyper-e2e/runner.mts --repo <path>           serves e2e requests for that checkout
 *   node ~/.hyper-e2e/runner.mts update --repo <path>    reviews and installs a changed runner.ts
 */
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import {
  accessSync,
  chmodSync,
  closeSync,
  constants,
  createWriteStream,
  existsSync,
  fstatSync,
  lstatSync,
  mkdirSync,
  opendirSync,
  openSync,
  readdirSync,
  readFileSync,
  readSync,
  realpathSync,
  renameSync,
  rmSync,
  writeFileSync,
  type WriteStream,
} from 'node:fs';
import { homedir } from 'node:os';
import { delimiter, isAbsolute, join, resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';
import type { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';

export const QUEUE_DIR = '.e2e-queue';
export const HEARTBEAT_INTERVAL_MS = 2_000;
const POLL_INTERVAL_MS = 500;
const JOB_TIMEOUT_MS = 60 * 60_000;
/** The container ends itself this long after the runner would have stopped it, in case the runner died first. */
const CONTAINER_TIMEOUT_SECONDS = JOB_TIMEOUT_MS / 1000 + 120;
/** How often an idle runner retries Docker while it is unreachable. */
const DOCKER_RETRY_INTERVAL_MS = 10_000;
/** A request the runner has not picked up by then was abandoned by its client. */
const REQUEST_LIFETIME_MS = 10 * 60_000;
const KEPT_JOBS = 30;
const MAX_REQUEST_BYTES = 64 * 1024;
const MAX_RUNNER_BYTES = 1024 * 1024;
/** Container output past this is dropped and the job stopped, so a runaway spec cannot fill the disk through the log. */
const MAX_JOB_LOG_BYTES = 64 * 1024 * 1024;
/** Artifacts past either cap stop the job and are deleted, so a spec cannot fill the disk through /results. */
const MAX_RESULTS_BYTES = 2 * 1024 ** 3;
const MAX_RESULTS_ENTRIES = 50_000;
/** A job folder holds its artifacts plus the log, the result and the artifacts folder itself. */
const MAX_JOB_ENTRIES = MAX_RESULTS_ENTRIES + 3;
const RESULTS_CHECK_INTERVAL_MS = 2_000;
/** Finished jobs past this total are pruned oldest first, so kept jobs cannot fill the disk either. */
const MAX_KEPT_BYTES = 10 * 1024 ** 3;
const KILL_RETRY_INTERVAL_MS = 5_000;
const DOCKER_COMMAND_TIMEOUT_MS = 30_000;
/** The container's user when the host has no POSIX ids, as on Windows, so the container never runs as root. */
const FALLBACK_CONTAINER_USER = '1000:1000';
/** Marks a checkout's containers, so a restarted runner can stop any its predecessor left running. */
const CONTAINER_LABEL = 'hyper-e2e.checkout';
/**
 * The workspace that holds playwright.config.ts and tests/e2e, relative to the
 * checkout. Requests name specs and builds relative to it, and Playwright runs
 * there, while the container mounts the whole checkout so hoisted dependencies
 * in its node_modules resolve.
 */
export const PROJECT_DIR = 'extensions/hyper';
export type E2eProject = 'hyper' | 'auto';

/** Fixed workspace settings; a request may choose a key, never a path or command. */
export const PROJECTS: Readonly<Record<E2eProject, {
  directory: string;
  extensionEnv: string;
  playwrightVersion: string;
  buildEnvironment: Readonly<Record<string, string>>;
}>> = {
  hyper: {
    directory: PROJECT_DIR,
    extensionEnv: 'HYPER_EXTENSION_PATH',
    playwrightVersion: '1.62.1',
    buildEnvironment: { HYPER_E2E_OUT_DIR: '' },
  },
  auto: {
    directory: 'extensions/auto',
    extensionEnv: 'AUTO_EXTENSION_PATH',
    playwrightVersion: '1.66.0',
    buildEnvironment: { AUTO_E2E_BUILD: '1', AUTO_E2E_OUT_DIR: '' },
  },
};

/** Folders, relative to the checkout, whose hidden entries the container sees empty. */
const MASKED_FOLDERS = ['.'];
/** Hidden project entries need `.wxt`, which each workspace's TypeScript config extends. */
const VISIBLE_HIDDEN_ENTRIES = new Set(['extensions/hyper/.wxt', 'extensions/auto/.wxt']);
/** Names that are safe inside a `--mount` option, which commas, quotes and `=` would break. */
const HIDDEN_NAME_PATTERN = /^\.[A-Za-z0-9_][A-Za-z0-9._-]*$/;
/** A masked path: a hidden name at the checkout root or in a supported workspace. */
const HIDDEN_PATH_PATTERN = /^(?:\.[A-Za-z0-9_][A-Za-z0-9._-]*|extensions\/(?:hyper|auto)\/\.[A-Za-z0-9_][A-Za-z0-9._-]*)$/;
const MAX_HIDDEN_ENTRIES = 64;
/** What Docker Desktop shares with its VM when its settings name no folders. */
const DEFAULT_SHARED_FOLDERS = ['/Users', '/Volumes', '/private', '/tmp', '/var/folders'];
const MAX_SETTINGS_BYTES = 1024 * 1024;
/** Cgroup cap on the container's memory, including its /tmp and /dev/shm tmpfs pages. */
const CONTAINER_MEMORY = '8g';
const LOGGED_GREP_LENGTH = 60;
const LOGGED_SPEC_LENGTH = 80;
const MAX_SPEC_LENGTH = 200;
const IMAGE_REPOSITORY = 'mcr.microsoft.com/playwright';
/**
 * The images the runner will run, by `@playwright/test` version: the
 * multi-platform index digest of `mcr.microsoft.com/playwright:v<version>-noble`.
 * Check a new one with `docker buildx imagetools inspect <that tag>` before
 * installing it, and drop versions the checkout no longer uses.
 */
export const PINNED_IMAGES: Readonly<Record<string, string>> = {
  '1.62.1': 'sha256:dcc5531e97840b9b5e794f2814476b21571c5124a3fca2267d73041f56e7580e',
  '1.66.0': 'sha256:34fd38488e4367bb217f88795119f8f07eb2822ee8684d7f24d3430945319bbe',
};
/** gVisor's Docker runtime, which gives the container its own user-space kernel when installed. */
export const GVISOR_RUNTIME = 'runsc';
/** Where pnpm installs each workspace's CLI, relative to the checkout mount. */
const playwrightCli = (project: E2eProject): string => `/work/${PROJECTS[project].directory}/node_modules/@playwright/test/cli.js`;
export const RUNNER_SOURCE = 'scripts/e2e-runner/runner.ts';

/** One e2e run the agent asks for. Each field maps onto one fixed Playwright option. */
export interface E2eRequest {
  id: string;
  project: E2eProject;
  specs: string[];
  grep?: string;
  grepInvert?: string;
  repeatEach?: number;
  workers?: number;
  /** A build under `output/` to load instead of `output/chrome-mv3-e2e`. */
  extensionDir?: string;
}

export interface E2eHeartbeat {
  pid: number;
  beatAt: number;
  runnerHash: string;
}

export interface E2eResult {
  exitCode: number;
  finishedAt: number;
  /** What the job folder holds, so pruning need not walk it again. */
  diskBytes: number;
}

/** The runner-owned folder; the agent sandbox can read it but not write it. */
export const runnerHome = (): string => join(homedir(), '.hyper-e2e');

/** The part of the runner folder jobs mount, which excludes the installed runner, so Docker need share nothing more. */
export const sharedRunnerFolder = (): string => join(runnerHome(), 'repos');

/** The installed runner, the only copy that runs. `.mts` loads as a module whatever package.json sits above it. */
export const installedRunner = (): string => join(runnerHome(), 'runner.mts');

/** A short key for one checkout, from its real path. */
const checkoutKey = (repo: string): string =>
  createHash('sha256').update(realpathSync(repo)).digest('hex').slice(0, 16);

/** The runner-owned state folder for one checkout. */
export const stateDirFor = (repo: string): string => join(sharedRunnerFolder(), checkoutKey(repo));

const ID_PATTERN = /^[a-z0-9][a-z0-9-]{7,63}$/;
const SPEC_PATTERN = /^tests\/e2e\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_-][A-Za-z0-9_.-]*\.spec\.ts(?::\d{1,6})?$/;
const EXTENSION_DIR_PATTERN = /^output\/[A-Za-z0-9_-][A-Za-z0-9_.-]*$/;
/**
 * Controls, format characters (bidi overrides, zero-width), line and paragraph
 * separators, unassigned and private-use code points, and every default-ignorable
 * character such as U+3164, which can all disguise text without being visible.
 */
const UNSAFE_TEXT = /[\p{Cc}\p{Cf}\p{Cs}\p{Co}\p{Cn}\p{Zl}\p{Zp}\p{Default_Ignorable_Code_Point}]/u;
/** Anything but printable ASCII, tab, newline and a carriage return that ends a line. */
const NOT_PLAIN_ASCII = '(?!\\r\\n)[^\\x20-\\x7e\\n\\t]';
const HAS_NOT_PLAIN_ASCII = new RegExp(NOT_PLAIN_ASCII, 'u');
const EACH_NOT_PLAIN_ASCII = new RegExp(NOT_PLAIN_ASCII, 'gu');
const REQUEST_KEYS = new Set(['id', 'project', 'specs', 'grep', 'grepInvert', 'repeatEach', 'workers', 'extensionDir']);

/** True for a plain JSON object, not an array or null. */
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** An optional request text field: 1-500 characters with nothing that could disguise it. */
function optionalText(record: Record<string, unknown>, key: string): string | undefined {
  const value = record[key];
  if (value === undefined) return undefined;
  if (typeof value !== 'string' || value.length === 0 || value.length > 500 || UNSAFE_TEXT.test(value)) {
    throw new Error(`${key} must be 1-500 printable characters`);
  }
  return value;
}

/** An optional request count: a whole number from 1 to `max`. */
function optionalInteger(record: Record<string, unknown>, key: string, max: number): number | undefined {
  const value = record[key];
  if (value === undefined) return undefined;
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > max) {
    throw new Error(`${key} must be an integer from 1 to ${max}`);
  }
  return value;
}

/**
 * Validates untrusted request JSON. Error messages never echo the input, since a
 * request file could be a symlink to a secret.
 */
export function parseRequest(value: unknown): E2eRequest {
  if (!isRecord(value)) throw new Error('request must be a JSON object');
  if (Object.keys(value).some((key) => !REQUEST_KEYS.has(key))) throw new Error('request has an unsupported field');
  const { extensionDir, id, project: projectValue = 'hyper', specs } = value;
  if (typeof id !== 'string' || !ID_PATTERN.test(id)) throw new Error('id is malformed');
  if (projectValue !== 'hyper' && projectValue !== 'auto') throw new Error('project must be hyper or auto');
  if (!Array.isArray(specs) || specs.length > 200) throw new Error('specs must be a list of at most 200 paths');
  for (const spec of specs) {
    if (typeof spec !== 'string' || spec.length > MAX_SPEC_LENGTH || !SPEC_PATTERN.test(spec)) {
      throw new Error(`each spec must be a path of at most ${MAX_SPEC_LENGTH} characters like tests/e2e/name.spec.ts, optionally with :line`);
    }
  }
  if (extensionDir !== undefined && (typeof extensionDir !== 'string' || !EXTENSION_DIR_PATTERN.test(extensionDir))) {
    throw new Error('extensionDir must be a folder directly under output/');
  }
  const request: E2eRequest = { id, project: projectValue, specs: specs as string[] };
  const grep = optionalText(value, 'grep');
  const grepInvert = optionalText(value, 'grepInvert');
  const repeatEach = optionalInteger(value, 'repeatEach', 50);
  const workers = optionalInteger(value, 'workers', 8);
  if (grep !== undefined) request.grep = grep;
  if (grepInvert !== undefined) request.grepInvert = grepInvert;
  if (repeatEach !== undefined) request.repeatEach = repeatEach;
  if (workers !== undefined) request.workers = workers;
  if (extensionDir !== undefined) request.extensionDir = extensionDir as string;
  return request;
}

/** The container's Playwright command line; values are joined to their flags so none can pose as a flag. */
export function playwrightArgs(request: E2eRequest): string[] {
  return [
    'node', playwrightCli(request.project), 'test',
    '--reporter=line',
    // Playwright deletes its output folder before a run, and the /results mount
    // point sits on the read-only root, so it writes to a folder inside the mount.
    '--output=/results/test-results',
    ...(request.grep === undefined ? [] : [`--grep=${request.grep}`]),
    ...(request.grepInvert === undefined ? [] : [`--grep-invert=${request.grepInvert}`]),
    ...(request.repeatEach === undefined ? [] : [`--repeat-each=${request.repeatEach}`]),
    ...(request.workers === undefined ? [] : [`--workers=${request.workers}`]),
    ...request.specs,
  ];
}

/** Hidden entries of the checkout and its project folder, which the container sees empty. */
export interface HiddenEntries {
  /** Paths relative to the checkout, such as `.git` or `extensions/hyper/.output`. */
  folders: string[];
  /** Files and other non-folders, such as `.env` or a worktree's `.git` file. */
  files: string[];
}

/**
 * The hidden entries the container must not read, such as `.git` and `.env`, at
 * the checkout's top level and in its project folder. Symlinks are left alone,
 * since inside the container they resolve within its own filesystem and cannot
 * reach host files. Throws, without echoing the name, for a name that cannot be
 * written into a `--mount` option, and when the project folder is reached through
 * a symlink, since a mount target must not lead out of the checkout.
 */
export function hiddenEntries(repo: string, projectName: E2eProject = 'hyper'): HiddenEntries {
  const projectDirectory = PROJECTS[projectName].directory;
  const project = join(repo, projectDirectory);
  if (!isOwnDirectory(project)) throw new Error(`${projectDirectory} must be a real folder inside the checkout`);
  const paths = [...MASKED_FOLDERS, projectDirectory].flatMap((folder) => readdirSync(join(repo, folder))
    .filter((name) => name.startsWith('.'))
    .map((name) => {
      if (!HIDDEN_NAME_PATTERN.test(name)) throw new Error('a hidden entry has a name that cannot be masked');
      return folder === '.' ? name : `${folder}/${name}`;
    }))
    .filter((path) => path !== `${projectDirectory}/.wxt`)
    .sort();
  if (paths.length > MAX_HIDDEN_ENTRIES) throw new Error(`the checkout has more than ${MAX_HIDDEN_ENTRIES} hidden entries`);
  const entries: HiddenEntries = { folders: [], files: [] };
  for (const path of paths) {
    const stats = lstatSync(join(repo, path));
    if (stats.isSymbolicLink()) continue;
    (stats.isDirectory() ? entries.folders : entries.files).push(path);
  }
  return entries;
}

interface ContainerOptions {
  image: string;
  /** A Docker runtime other than the default runc, such as gVisor's. */
  runtime?: string;
  name: string;
  /** The checkout's key, set as a label so leftover containers can be found. */
  checkout: string;
  repo: string;
  resultsDir: string;
  /** A non-root `uid:gid`. */
  user: string;
  hidden: HiddenEntries;
  /** A runner-owned empty file, mounted over each hidden file. */
  emptyFile: string;
}

/**
 * The `docker run` arguments: no network, read-only repo and root filesystem, no
 * capabilities, no root, and hidden top-level entries covered by empty ones.
 * Playwright runs under `timeout`, so the container ends itself even if the
 * runner that should stop it is gone.
 */
export function dockerRunArgs(request: E2eRequest, options: ContainerOptions): string[] {
  const project = PROJECTS[request.project];
  for (const path of [options.repo, options.resultsDir, options.emptyFile]) {
    if (path.includes(',') || path.includes('"')) throw new Error('paths with commas or quotes cannot be mounted');
  }
  for (const name of [...options.hidden.folders, ...options.hidden.files]) {
    const workspaceHidden = name.startsWith(`${PROJECTS[request.project].directory}/.`);
    const checkoutHidden = name.startsWith('.') && !name.includes('/');
    if (!HIDDEN_PATH_PATTERN.test(name) || (!workspaceHidden && !checkoutHidden) || VISIBLE_HIDDEN_ENTRIES.has(name)) {
      throw new Error('a hidden entry cannot be masked');
    }
  }
  if (!/^\d+:\d+$/.test(options.user) || options.user.startsWith('0:')) throw new Error('the container user must be a non-root uid:gid');
  return [
    'run', '--rm', '--init',
    '--name', options.name,
    '--label', `${CONTAINER_LABEL}=${options.checkout}`,
    ...(options.runtime === undefined ? [] : ['--runtime', options.runtime]),
    '--network', 'none',
    '--read-only',
    '--tmpfs', '/tmp:rw,exec,nosuid,size=4g',
    '--cap-drop', 'ALL',
    '--security-opt', 'no-new-privileges',
    '--pids-limit', '4096',
    '--memory', CONTAINER_MEMORY,
    '--memory-swap', CONTAINER_MEMORY,
    '--shm-size', '2g',
    '--user', options.user,
    '--env', 'HOME=/tmp',
    '--env', 'HYPER_E2E_OFFLINE=1',
    ...(request.extensionDir === undefined ? [] : ['--env', `${project.extensionEnv}=/work/${project.directory}/${request.extensionDir}`]),
    '--mount', `type=bind,source=${options.repo},target=/work,readonly`,
    ...options.hidden.folders.flatMap((name) => ['--mount', `type=tmpfs,target=/work/${name},tmpfs-size=4096,tmpfs-mode=0555`]),
    ...options.hidden.files.flatMap((name) => ['--mount', `type=bind,source=${options.emptyFile},target=/work/${name},readonly`]),
    '--mount', `type=bind,source=${options.resultsDir},target=/results`,
    '--workdir', `/work/${project.directory}`,
    options.image,
    'timeout', '--kill-after=30s', `${CONTAINER_TIMEOUT_SECONDS}s`,
    ...playwrightArgs(request),
  ];
}

/** Hex SHA-256 of a file's bytes, which identifies a runner version. */
const sha256 = (content: Buffer): string => createHash('sha256').update(content).digest('hex');

/** Prints a timestamped line to the runner's own terminal; pass agent text through `printable` first. */
const log = (message: string) => console.log(`[hyper-e2e ${new Date().toLocaleTimeString()}] ${message}`);

/**
 * Makes untrusted text safe to print. Only printable ASCII, tabs and line breaks
 * pass through; every other character becomes a visible escape, since an
 * allowlist cannot miss a character that hides or rewrites output.
 */
export const printable = (text: string): string => text.replace(
  EACH_NOT_PLAIN_ASCII,
  (character) => `\\u{${character.codePointAt(0)!.toString(16)}}`,
);

/** A short, single-line, escaped form of untrusted text for the runner's own log. */
const loggable = (text: string, maxLength: number): string => {
  const flat = printable(text.replace(/\s+/g, ' '));
  return JSON.stringify(flat.length > maxLength ? `${flat.slice(0, maxLength)}...` : flat);
};

/** An error's message, escaped, for the runner's own log. */
const describeError = (error: unknown): string =>
  printable(error instanceof Error ? error.message : String(error));

/** Writes a runner-owned file whole, so a reader never sees half of it. */
function writeAtomically(path: string, content: string): void {
  const temporary = `${path}.${randomBytes(4).toString('hex')}.tmp`;
  writeFileSync(temporary, content);
  renameSync(temporary, path);
}

/**
 * True when `path` is a real directory reached through no symlink. `path` must
 * be built from a real path, so any symlinked component makes them differ.
 */
function isOwnDirectory(path: string): boolean {
  try {
    return realpathSync(path) === path && lstatSync(path).isDirectory();
  } catch {
    return false;
  }
}

/** True when the agent queued `path` recently enough that its client is still waiting. */
function isFresh(path: string): boolean {
  try {
    return Date.now() - lstatSync(path).mtimeMs < REQUEST_LIFETIME_MS;
  } catch {
    return false;
  }
}

/**
 * Reads a small file the agent controls. A final symlink or a hard link could
 * point it at a host secret, so both are refused, and every failure throws the
 * same message, so the error reveals neither content nor whether a path exists.
 * The open never waits, so a planted named pipe cannot stall the runner.
 */
export function readUntrustedFile(path: string, maxBytes: number): Buffer {
  let descriptor: number;
  try {
    descriptor = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  } catch {
    throw new Error('not a small regular file');
  }
  try {
    const stats = fstatSync(descriptor);
    if (!stats.isFile() || stats.nlink !== 1 || stats.size > maxBytes) throw new Error('not a small regular file');
    const buffer = Buffer.alloc(stats.size);
    let read = 0;
    while (read < stats.size) {
      const count = readSync(descriptor, buffer, read, stats.size - read, read);
      if (count === 0) break;
      read += count;
    }
    return buffer.subarray(0, read);
  } finally {
    closeSync(descriptor);
  }
}

/** The digest-pinned image paired with the selected workspace's Playwright CLI. */
export function playwrightImage(project: E2eProject = 'hyper'): { version: string; image: string } {
  const version = PROJECTS[project].playwrightVersion;
  if (!Object.hasOwn(PINNED_IMAGES, version)) {
    throw new Error(
      `Playwright ${version} has no pinned image; add its digest to PINNED_IMAGES in ${RUNNER_SOURCE} and install that change`,
    );
  }
  // The digest alone names the image; a tag beside it would only invite reading it as what runs.
  return { version, image: `${IMAGE_REPOSITORY}@${PINNED_IMAGES[version]}` };
}

/** The checkout's runner.ts, read as untrusted data; undefined when it is missing or unsafe to read. */
function repoRunnerSource(repo: string): Buffer | undefined {
  try {
    return readUntrustedFile(join(repo, RUNNER_SOURCE), MAX_RUNNER_BYTES);
  } catch {
    return undefined;
  }
}

/**
 * Disk use of a folder the container wrote, counting symlinks as themselves.
 * It stops past `maxEntries`, so a flood of files cannot stall the runner, and
 * counts folders it cannot open, since their contents go unmeasured.
 */
export function folderUsage(path: string, maxEntries: number): { bytes: number; entries: number; unreadable: number } {
  let bytes = 0;
  let entries = 0;
  let unreadable = 0;
  const pending = [path];
  while (pending.length > 0 && entries <= maxEntries) {
    const folderPath = pending.pop()!;
    let folder;
    try {
      folder = opendirSync(folderPath);
    } catch (error) {
      // A folder the container removed after the listing is fine; one it made unreadable hides its size.
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') unreadable++;
      continue;
    }
    try {
      for (let entry = folder.readSync(); entry !== null && entries <= maxEntries; entry = folder.readSync()) {
        const child = join(folderPath, entry.name);
        entries++;
        try {
          const stats = lstatSync(child);
          bytes += Math.max(stats.size, (stats.blocks || 0) * 512);
          if (stats.isDirectory()) pending.push(child);
        } catch {
          // The container removed it after the listing.
        }
      }
    } finally {
      folder.closeSync();
    }
  }
  return { bytes, entries, unreadable };
}

/**
 * Makes a finished job's artifacts plain: symlinks, pipes, sockets and devices
 * are deleted, so no host tool that opens the folder is sent elsewhere; set-id
 * bits are cleared; and folders get owner access, so the runner can measure and
 * delete them. Run only once the container is gone, since chmod follows a link
 * swapped in after the lstat. Returns how many entries it deleted.
 */
export function sanitizeArtifacts(path: string): number {
  let removed = 0;
  const makePlain = (entry: string, mode: number, folder: boolean) => {
    const plain = folder ? (mode & 0o777) | 0o700 : mode & 0o777;
    if ((mode & 0o7777) !== plain) chmodSync(entry, plain);
  };
  const root = lstatSync(path);
  if (!root.isDirectory()) throw new Error('the artifacts folder is not a folder');
  makePlain(path, root.mode, true);
  const pending = [path];
  while (pending.length > 0) {
    const folderPath = pending.pop()!;
    for (const name of readdirSync(folderPath)) {
      const child = join(folderPath, name);
      const stats = lstatSync(child);
      if (stats.isDirectory()) {
        makePlain(child, stats.mode, true);
        pending.push(child);
      } else if (stats.isFile()) {
        makePlain(child, stats.mode, false);
      } else {
        rmSync(child, { force: true });
        removed++;
      }
    }
  }
  return removed;
}

/**
 * The absolute path of the executable `name` on PATH, skipping relative entries,
 * which resolve against the working directory, and any executable inside an
 * excluded folder, such as the checkout the agent can write.
 */
export function findExecutable(name: string, excluded: string[], path = process.env.PATH ?? ''): string {
  const fileName = process.platform === 'win32' ? `${name}.exe` : name;
  for (const folder of path.split(delimiter)) {
    if (!isAbsolute(folder)) continue;
    try {
      const candidate = realpathSync(join(folder, fileName));
      if (excluded.some((excludedFolder) => isWithin(candidate, realpathSync(excludedFolder)))) continue;
      if (!lstatSync(candidate).isFile()) continue;
      accessSync(candidate, constants.X_OK);
      return candidate;
    } catch {
      // Not here; try the next PATH entry.
    }
  }
  throw new Error(`could not find ${name} on PATH outside the checkout`);
}

/**
 * Whether a runc version has the November 2025 mount-race fixes (CVE-2025-31133,
 * CVE-2025-52565, CVE-2025-52881): 1.2.8, 1.3.3, 1.4.0-rc.3 or later.
 */
export function runcIsPatched(version: string): boolean | undefined {
  const match = /^v?(\d+)\.(\d+)\.(\d+)(?:-rc\.(\d+))?/.exec(version);
  if (!match) return undefined;
  const [major, minor, patch, rc] = match.slice(1).map((part) => (part === undefined ? undefined : Number(part)));
  if (major! !== 1) return major! > 1;
  if (minor! < 2) return false;
  if (minor === 2) return patch! >= 8;
  if (minor === 3) return patch! >= 3;
  if (minor === 4 && patch === 0 && rc !== undefined) return rc >= 3;
  return true;
}

/** A finished or abandoned job folder, as pruning sees it. */
export interface KeptJob {
  id: string;
  /** When the job finished, or when its folder last changed if it never did. */
  finishedAt: number;
  bytes: number;
}

/**
 * The jobs to delete: all but the newest `maxJobs`, and any past `maxBytes` in
 * total. Newest is by finish time, never by the agent-chosen id, and the job
 * that just finished is always kept, so its client can read its result.
 */
export function jobsToPrune(jobs: KeptJob[], justFinished: string, maxJobs = KEPT_JOBS, maxBytes = MAX_KEPT_BYTES): string[] {
  const ordered = [...jobs].sort((a, b) =>
    Number(b.id === justFinished) - Number(a.id === justFinished) || b.finishedAt - a.finishedAt);
  let keptBytes = 0;
  return ordered.filter((job, index) => {
    const prune = index > 0 && (index >= maxJobs || keptBytes + job.bytes > maxBytes);
    if (!prune) keptBytes += job.bytes;
    return prune;
  }).map((job) => job.id);
}

/** Why a job's artifacts must be stopped and deleted, or undefined while they are within bounds. */
function artifactsOverflow(resultsDir: string): string | undefined {
  const usage = folderUsage(resultsDir, MAX_RESULTS_ENTRIES);
  if (usage.unreadable > 0) return 'include a folder the runner cannot read';
  if (usage.bytes <= MAX_RESULTS_BYTES && usage.entries <= MAX_RESULTS_ENTRIES) return undefined;
  return `passed ${MAX_RESULTS_BYTES / 1024 ** 3} GB or ${MAX_RESULTS_ENTRIES} files`;
}

/** The container's `uid:gid`: the user's own ids, or a fixed non-root one where the host has none. */
const containerUser = (): string => (typeof process.getuid === 'function' && typeof process.getgid === 'function'
  ? `${process.getuid()}:${process.getgid()}`
  : FALLBACK_CONTAINER_USER);

/** True when `path` is `folder` or inside it; both must be absolute. */
const isWithin = (path: string, folder: string): boolean => {
  const parent = resolve(folder);
  return path === parent || path.startsWith(parent.endsWith('/') ? parent : `${parent}/`);
};

/**
 * Compares Docker Desktop's file sharing with the folders the runner mounts.
 * `broad` lists shared folders reaching beyond them, which a container that
 * escaped into Docker's VM could read; `missing` lists mounted folders no
 * shared folder covers, whose mounts Docker would deny.
 */
export function fileSharingGaps(settings: unknown, mounted: string[]): { broad: string[]; missing: string[] } {
  const listed = isRecord(settings) ? settings.FilesharingDirectories ?? settings.filesharingDirectories : undefined;
  const shared = Array.isArray(listed) && listed.every((folder) => typeof folder === 'string' && folder.startsWith('/'))
    ? listed as string[]
    : DEFAULT_SHARED_FOLDERS;
  return {
    broad: shared.filter((folder) => !mounted.some((path) => isWithin(resolve(folder), path))),
    missing: mounted.filter((path) => !shared.some((folder) => isWithin(path, folder))),
  };
}

/** Docker Desktop's settings on macOS, or undefined where it has none, such as with another Docker engine. */
function dockerDesktopSettings(): unknown {
  if (process.platform !== 'darwin') return undefined;
  const folder = join(homedir(), 'Library', 'Group Containers', 'group.com.docker');
  for (const name of ['settings-store.json', 'settings.json']) {
    try {
      return JSON.parse(readUntrustedFile(join(folder, name), MAX_SETTINGS_BYTES).toString('utf8'));
    } catch {
      // Try the older settings file, then give up quietly.
    }
  }
  return undefined;
}

/** True when `docker info`'s runtimes JSON lists gVisor's runtime. */
export function listsGvisor(runtimes: string): boolean {
  try {
    const parsed = JSON.parse(runtimes) as unknown;
    return isRecord(parsed) && Object.hasOwn(parsed, GVISOR_RUNTIME);
  } catch {
    return false;
  }
}

/** gVisor's runtime when Docker has it, else undefined for Docker's default. */
function gvisorRuntime(docker: string): string | undefined {
  const result = spawnSync(docker, ['info', '--format', '{{json .Runtimes}}'], {
    encoding: 'utf8',
    timeout: DOCKER_COMMAND_TIMEOUT_MS,
  });
  return result.status === 0 && listsGvisor(result.stdout) ? GVISOR_RUNTIME : undefined;
}

/** The docker process of the current job: a `docker run`, stopped by its container name, or a `docker pull`, stopped directly. */
interface RunningDocker {
  id: string;
  child: ChildProcess;
  output: WriteStream;
  container: string | undefined;
  stopReason: string | undefined;
  /** Repeats the stop until docker exits, since one `docker kill` can fail. */
  stopRetry: NodeJS.Timeout | undefined;
}

/** Appends a runner note to a job log, unless the log already failed. */
function note(output: WriteStream, text: string): void {
  if (!output.destroyed) output.write(`[hyper-e2e] ${text}\n`);
}

/** True when `path` exists, without following a final symlink. */
function entryExists(path: string): boolean {
  try {
    lstatSync(path);
    return true;
  } catch {
    return false;
  }
}

/** The specs of a request for the runner's own log: the first, cut short, and how many more. */
function describeSpecs(specs: string[]): string {
  if (specs.length === 0) return 'all specs';
  const first = specs[0]!.length > LOGGED_SPEC_LENGTH ? `${specs[0]!.slice(0, LOGGED_SPEC_LENGTH)}...` : specs[0]!;
  return specs.length === 1 ? first : `${first} and ${specs.length - 1} more`;
}

/** Asks the user on the runner's own terminal; no answer, or no terminal, means no. */
async function confirmOnTerminal(question: string): Promise<boolean> {
  if (!process.stdin.isTTY) return false;
  const prompt = createInterface({ input: process.stdin, output: process.stdout });
  try {
    return (await prompt.question(`${question} [y/N] `)).trim().toLowerCase() === 'y';
  } catch {
    // Ctrl+D or Ctrl+C closes the prompt without an answer, which means no.
    return false;
  } finally {
    prompt.close();
  }
}

/** Serves one checkout's queue, one job at a time. */
class Runner {
  private readonly repo: string;
  /** The checkout folder's identity at startup, so a swapped-in folder or link is caught. */
  private readonly repoIdentity: { dev: number; ino: number };
  private readonly docker: string;
  private readonly requestsDir: string;
  private readonly cancelDir: string;
  private readonly stateDir: string;
  private readonly jobsDir: string;
  private readonly checkout: string;
  private readonly emptyFile: string;
  private readonly runnerHash: string;
  private current: RunningDocker | undefined;
  private busy = false;
  private readonly refused = new Set<string>();
  private readonly reportedFaults = new Map<string, string>();
  /** False until a Docker that answered was checked for containers an earlier runner left running. */
  private leftoversChecked = false;
  private nextLeftoverCheckAt = 0;
  private toldRuncUnknown = false;

  constructor(repo: string, docker: string) {
    this.repo = repo;
    const stats = lstatSync(repo);
    this.repoIdentity = { dev: stats.dev, ino: stats.ino };
    this.docker = docker;
    this.requestsDir = join(repo, QUEUE_DIR, 'requests');
    this.cancelDir = join(repo, QUEUE_DIR, 'cancel');
    this.checkout = checkoutKey(repo);
    this.stateDir = stateDirFor(repo);
    mkdirSync(join(this.stateDir, 'jobs'), { recursive: true });
    this.jobsDir = realpathSync(join(this.stateDir, 'jobs'));
    this.emptyFile = join(realpathSync(sharedRunnerFolder()), 'empty');
    writeAtomically(this.emptyFile, '');
    this.runnerHash = sha256(readFileSync(fileURLToPath(import.meta.url)));
  }

  /**
   * Starts the heartbeat and queue timers and stops any running container when
   * the runner exits. Resolves to false, serving nothing, when the user declines
   * to serve while Docker Desktop shares too much.
   */
  async start(): Promise<boolean> {
    log(`Serving e2e requests for ${this.repo}`);
    log(`Results: ${this.jobsDir}`);
    this.warnIfRepoRunnerDiffers();
    if (this.checkDocker()) {
      this.leftoversChecked = this.stopLeftoverContainers();
      this.reportKernelIsolation();
    }
    if (!await this.confirmFileSharing()) return false;
    this.beat();
    setInterval(() => this.guard('heartbeat', () => this.beat()), HEARTBEAT_INTERVAL_MS);
    setInterval(() => this.guard('queue', () => this.poll()), POLL_INTERVAL_MS);
    const shutdown = (exitCode: number) => {
      this.stopDocker();
      try {
        rmSync(join(this.stateDir, 'heartbeat.json'), { force: true });
      } finally {
        process.exit(exitCode);
      }
    };
    const stop = () => {
      log('Stopping');
      shutdown(0);
    };
    // A fault no guard foresaw must not leave a container running with no timeout.
    const fail = (error: unknown) => {
      log(`Stopping after an unexpected error: ${describeError(error)}`);
      shutdown(1);
    };
    // SIGHUP is what closing the terminal window sends.
    for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGQUIT'] as const) process.on(signal, stop);
    process.on('uncaughtException', fail);
    process.on('unhandledRejection', fail);
    return true;
  }

  /**
   * Runs one timer tick. The agent can make the queue unreadable or fill the
   * disk, so a failure is logged once per distinct message instead of stopping
   * the runner.
   */
  private guard(task: string, tick: () => void): void {
    try {
      tick();
      this.reportedFaults.delete(task);
    } catch (error) {
      const message = describeError(error);
      if (this.reportedFaults.get(task) === message) return;
      this.reportedFaults.set(task, message);
      log(`WARNING: ${task} failed: ${message}`);
    }
  }

  /**
   * Warns in the runner's own terminal, which agent code cannot suppress, while
   * the checkout's runner.ts differs from this one: at startup and before every
   * job, so job output cannot scroll the warning away.
   */
  private warnIfRepoRunnerDiffers(): void {
    const source = repoRunnerSource(this.repo);
    const hash = source === undefined ? undefined : sha256(source);
    if (hash === undefined || hash === this.runnerHash) return;
    log(`WARNING: ${RUNNER_SOURCE} differs from this installed runner.`);
    log(`To review the diff and install it: node "${installedRunner()}" update --repo "${this.repo}"`);
  }

  /**
   * Docker Desktop's file sharing against what jobs mount: the checkout and the
   * runner's job folders, but not the installed runner, which a container that
   * escaped into Docker's VM could otherwise rewrite. Undefined without Docker Desktop.
   */
  private fileSharing(): { broad: string[]; missing: string[]; mounted: string[] } | undefined {
    const settings = dockerDesktopSettings();
    if (settings === undefined) return undefined;
    const mounted = [this.repo, realpathSync(sharedRunnerFolder())];
    return { ...fileSharingGaps(settings, mounted), mounted };
  }

  /**
   * Warns when Docker Desktop shares too little to mount, or more of the Mac
   * than jobs need, and then asks the user whether to serve anyway, since a
   * container escape would reach every shared folder.
   */
  private async confirmFileSharing(): Promise<boolean> {
    const sharing = this.fileSharing();
    if (sharing === undefined) return true;
    const { broad, missing, mounted } = sharing;
    if (broad.length > 0) log(`WARNING: Docker Desktop shares ${broad.join(', ')} with its VM, beyond what e2e jobs need.`);
    if (missing.length > 0) log(`WARNING: Docker Desktop does not share ${missing.join(', ')}, so e2e jobs cannot mount it.`);
    if (broad.length === 0 && missing.length === 0) return true;
    log(`In Docker Desktop, set Settings > Resources > File sharing to only: ${mounted.join(', ')}`);
    if (broad.length === 0) return true;
    log('A container that escaped into Docker\'s VM could read and change everything shared.');
    if (await confirmOnTerminal('Serve e2e jobs with this file sharing anyway?')) return true;
    log('Not serving. Narrow the file sharing and restart Docker Desktop, then start the runner again.');
    return false;
  }

  /** Repeats the broad file sharing warning before each job, so job output cannot scroll it away. */
  private warnIfDockerSharesTooMuch(): void {
    const broad = this.fileSharing()?.broad ?? [];
    if (broad.length > 0) log(`WARNING: Docker Desktop shares ${broad.join(', ')} with its VM, beyond what e2e jobs need.`);
  }

  /** Says whether containers get gVisor's own kernel or share the kernel of Docker's VM. */
  private reportKernelIsolation(): void {
    if (gvisorRuntime(this.docker) !== undefined) {
      log('Containers run under gVisor, with their own user-space kernel');
      return;
    }
    log('Note: gVisor is not installed, so containers share the kernel of Docker\'s VM; a kernel bug could let one escape into it.');
    log('Installing gVisor\'s runsc as a Docker runtime, as README.md describes, adds a stronger boundary.');
    const refusal = this.runcRefusal();
    if (refusal !== undefined) log(`WARNING: ${refusal}`);
    this.warnIfDockerRunsAsRoot();
  }

  /**
   * Warns where Docker runs natively on Linux as root with no user namespaces,
   * since there a container escape is root on this machine, not in a VM.
   */
  private warnIfDockerRunsAsRoot(): void {
    if (process.platform !== 'linux') return;
    const result = spawnSync(this.docker, ['info', '--format', '{{json .SecurityOptions}} {{json .OperatingSystem}}'], {
      encoding: 'utf8',
      timeout: DOCKER_COMMAND_TIMEOUT_MS,
    });
    if (result.status !== 0 || /name=rootless|name=userns|Docker Desktop/.test(result.stdout)) return;
    log('WARNING: Docker runs as root on this machine, so a container escape would be root here.');
    log('Rootless Docker, or gVisor as README.md describes, keeps an escape from reaching your account.');
  }

  /**
   * Why jobs must not run on Docker's default runtime: a runc without the
   * November 2025 mount-race fixes, which the agent could reach through the
   * masking mounts made in the checkout it controls. Undefined when runc is
   * patched or its version is unknown, which is logged once.
   */
  private runcRefusal(): string | undefined {
    const result = spawnSync(this.docker, ['version', '--format', '{{json .Server.Components}}'], {
      encoding: 'utf8',
      timeout: DOCKER_COMMAND_TIMEOUT_MS,
    });
    let version: unknown;
    try {
      const components = JSON.parse(result.stdout) as unknown;
      const runc = Array.isArray(components) ? components.find((component) => isRecord(component) && component.Name === 'runc') : undefined;
      version = isRecord(runc) ? runc.Version : undefined;
    } catch {
      // Docker did not answer; the job itself will report that.
      return undefined;
    }
    const patched = typeof version === 'string' ? runcIsPatched(version) : undefined;
    if (patched === undefined) {
      if (!this.toldRuncUnknown) log('Note: could not read the runc version, so the runner cannot check it for known escapes; keep Docker up to date.');
      this.toldRuncUnknown = true;
      return undefined;
    }
    if (patched) return undefined;
    return `runc ${printable(version as string)} has known container escapes (CVE-2025-31133 and others); update Docker, or install gVisor as README.md describes`;
  }

  /**
   * Throws unless the checkout path still names the folder the runner started
   * with, since Docker would follow a link swapped in for it to any host folder.
   */
  private checkCheckout(): void {
    let same = false;
    try {
      const stats = lstatSync(this.repo);
      same = stats.isDirectory() && stats.dev === this.repoIdentity.dev && stats.ino === this.repoIdentity.ino
        && realpathSync(this.repo) === this.repo;
    } catch {
      // A missing checkout is not the same folder either.
    }
    if (!same) throw new Error(`${this.repo} is no longer the folder the runner started with; restart the runner once it is`);
  }

  /** Logs whether Docker answers; true when it does. */
  private checkDocker(): boolean {
    const result = spawnSync(this.docker, ['version', '--format', '{{.Server.Version}}'], {
      encoding: 'utf8',
      timeout: DOCKER_COMMAND_TIMEOUT_MS,
    });
    if (result.status === 0) log(`Docker ${result.stdout.trim()} is ready`);
    else log('WARNING: Docker is not reachable yet; start Docker Desktop (or the Docker daemon) before running e2e');
    return result.status === 0;
  }

  /**
   * Stops containers an earlier runner for this checkout left behind, for
   * example after it was killed outright. Call it only while no job runs, since
   * the current job's container carries the same label. True once Docker answered.
   */
  private stopLeftoverContainers(): boolean {
    const listed = spawnSync(this.docker, ['ps', '--quiet', '--filter', `label=${CONTAINER_LABEL}=${this.checkout}`], {
      encoding: 'utf8',
      timeout: DOCKER_COMMAND_TIMEOUT_MS,
    });
    if (listed.status !== 0) return false;
    const containers = listed.stdout.split('\n').map((line) => line.trim()).filter(Boolean);
    if (containers.length === 0) return true;
    log(`Stopping ${containers.length} container(s) left running by an earlier runner`);
    spawnSync(this.docker, ['kill', ...containers], { stdio: 'ignore', timeout: DOCKER_COMMAND_TIMEOUT_MS });
    return true;
  }

  private beat(): void {
    const heartbeat: E2eHeartbeat = { pid: process.pid, beatAt: Date.now(), runnerHash: this.runnerHash };
    writeAtomically(join(this.stateDir, 'heartbeat.json'), JSON.stringify(heartbeat));
  }

  private poll(): void {
    if (this.current) {
      if (isOwnDirectory(this.cancelDir) && entryExists(join(this.cancelDir, this.current.id))) this.cancel('Cancelled by the client');
      return;
    }
    if (this.busy) return;
    // Docker was down at startup, so keep checking, while idle, for containers an earlier runner left running.
    if (!this.leftoversChecked && Date.now() >= this.nextLeftoverCheckAt) {
      this.nextLeftoverCheckAt = Date.now() + DOCKER_RETRY_INTERVAL_MS;
      this.leftoversChecked = this.stopLeftoverContainers();
    }
    if (!isOwnDirectory(this.requestsDir)) return;
    const next = readdirSync(this.requestsDir)
      .filter((name) => name.endsWith('.json'))
      .map((name) => name.slice(0, -'.json'.length))
      .filter((id) => ID_PATTERN.test(id) && !this.refused.has(id) && !existsSync(join(this.jobsDir, id)))
      .filter((id) => isFresh(join(this.requestsDir, `${id}.json`)))
      .sort()[0];
    if (next === undefined) return;
    this.busy = true;
    void this.run(next)
      .catch((error: unknown) => log(`WARNING: job ${next} failed in the runner: ${describeError(error)}`))
      .finally(() => {
        this.busy = false;
        this.guard('cleanup', () => this.prune(next));
      });
  }

  /**
   * Stops the current job's docker process, then repeats the stop every few
   * seconds until docker exits, since one `docker kill` can fail. The reason is
   * logged once and later calls do nothing.
   */
  private cancel(reason: string): void {
    const current = this.current;
    if (!current || current.stopReason !== undefined) return;
    current.stopReason = reason;
    if (!current.output.destroyed) current.output.write(`\n[hyper-e2e] ${reason}\n`);
    current.stopRetry = setInterval(() => {
      if (this.current === current) this.stopDocker();
    }, KILL_RETRY_INTERVAL_MS);
    this.stopDocker();
  }

  /** Kills the current `docker run` container by name, or the `docker pull` process itself. */
  private stopDocker(): void {
    if (!this.current) return;
    if (this.current.container === undefined) this.current.child.kill();
    else spawnSync(this.docker, ['kill', this.current.container], { stdio: 'ignore', timeout: DOCKER_COMMAND_TIMEOUT_MS });
  }

  /** A job's container name; the checkout's key keeps another checkout's job of the same id apart. */
  private containerName(id: string): string {
    return `hyper-e2e-${this.checkout}-${id}`;
  }

  private async run(id: string): Promise<void> {
    const jobDir = join(this.jobsDir, id);
    const resultsDir = join(jobDir, 'test-results');
    try {
      // Created fresh, never reused, and checked for symlinks, since it is bind-mounted writable.
      mkdirSync(jobDir);
      mkdirSync(resultsDir);
      if (realpathSync(resultsDir) !== resultsDir) throw new Error('the results folder resolves elsewhere');
    } catch (error) {
      this.refused.add(id);
      log(`Refused ${id}: ${error instanceof Error ? describeError(error) : 'could not create its job folder'}`);
      return;
    }
    const output = createWriteStream(join(jobDir, 'output.log'), { flags: 'wx' });
    output.on('error', (error) => {
      log(`WARNING: could not write the log of ${id}: ${describeError(error)}`);
      this.cancel('Stopped: the job log could not be written');
    });
    let exitCode: number;
    try {
      exitCode = await this.runJob(id, resultsDir, output);
    } catch (error) {
      log(`WARNING: job ${id} failed in the runner: ${describeError(error)}`);
      exitCode = 2;
    }
    exitCode = this.checkArtifacts(id, resultsDir, output, exitCode);
    // end() calls back even after a write error, so every job gets a result the client can read.
    await new Promise<void>((done) => output.end(() => done()));
    const { bytes } = folderUsage(jobDir, MAX_JOB_ENTRIES);
    const result: E2eResult = { exitCode, finishedAt: Date.now(), diskBytes: bytes };
    writeAtomically(join(jobDir, 'result.json'), JSON.stringify(result));
    log(`Finished ${id} with exit code ${exitCode}`);
  }

  /**
   * Makes a finished job's artifacts safe to keep and resolves to its exit code:
   * the container is made sure to be gone, links and special files are deleted,
   * and every artifact is deleted when they passed their cap in between the
   * watcher's checks, or when the checkout was swapped during the job, since the
   * container could then have read another host folder.
   */
  private checkArtifacts(id: string, resultsDir: string, output: WriteStream, exitCode: number): number {
    // `docker run` exits with its container, but a container whose docker died must not write on.
    spawnSync(this.docker, ['kill', this.containerName(id)], { stdio: 'ignore', timeout: DOCKER_COMMAND_TIMEOUT_MS });
    let reason: string | undefined;
    try {
      const removed = sanitizeArtifacts(resultsDir);
      if (removed > 0) note(output, `Deleted ${removed} links or special files from the job's artifacts`);
      reason = artifactsOverflow(resultsDir);
    } catch (error) {
      log(`WARNING: could not check the artifacts of ${id}: ${describeError(error)}`);
      reason = 'could not be checked';
    }
    try {
      this.checkCheckout();
    } catch {
      log(`WARNING: ${this.repo} was replaced while job ${id} ran, so the job may have mounted another host folder.`);
      log('Its artifacts were deleted. Check the checkout and its parent folder before you trust the job log.');
      reason = 'came from a checkout that was replaced while the job ran';
    }
    if (reason === undefined) return exitCode;
    try {
      rmSync(resultsDir, { force: true, recursive: true });
      mkdirSync(resultsDir);
    } catch (error) {
      log(`WARNING: could not delete the artifacts of ${id}: ${describeError(error)}`);
    }
    note(output, `Deleted the job's artifacts, which ${reason}`);
    return exitCode === 0 ? 1 : exitCode;
  }

  /**
   * Reads a queued request. The queue folders are checked before and after the
   * read, so swapping a folder for a symlink cannot point the read elsewhere
   * unless it is swapped back within that instant, and even then only at a file
   * named like a request, whose content never reaches the log.
   */
  private readRequest(id: string): unknown {
    if (!isOwnDirectory(this.requestsDir)) throw new Error('the queue folder is not a plain folder');
    const content = readUntrustedFile(join(this.requestsDir, `${id}.json`), MAX_REQUEST_BYTES);
    if (!isOwnDirectory(this.requestsDir)) throw new Error('the queue folder is not a plain folder');
    try {
      return JSON.parse(content.toString('utf8'));
    } catch {
      // JSON.parse quotes the text around a syntax error, so its message must not reach the log.
      throw new Error('request is not valid JSON');
    }
  }

  /** Validates the request, pulls the image if needed and runs the container; resolves to the job's exit code. */
  private async runJob(id: string, resultsDir: string, output: WriteStream): Promise<number> {
    this.warnIfRepoRunnerDiffers();
    this.warnIfDockerSharesTooMuch();
    let request: E2eRequest;
    let version: string;
    let image: string;
    try {
      this.checkCheckout();
      request = parseRequest(this.readRequest(id));
      if (request.id !== id) throw new Error('id does not match the file name');
      ({ version, image } = playwrightImage(request.project));
    } catch (error) {
      note(output, `Rejected request: ${error instanceof Error ? error.message : 'unreadable'}`);
      return 2;
    }

    // The grep is agent text, so the trusted terminal shows it short, on one line and escaped.
    const grep = request.grep === undefined ? '' : ` -g ${loggable(request.grep, LOGGED_GREP_LENGTH)}`;
    log(`Running ${id}: ${describeSpecs(request.specs)}${grep}`);
    const runtime = gvisorRuntime(this.docker);
    const refusal = runtime === undefined ? this.runcRefusal() : undefined;
    if (refusal !== undefined) {
      log(`Refused ${id}: ${refusal}`);
      note(output, `Refused: ${refusal}`);
      return 2;
    }
    if (spawnSync(this.docker, ['image', 'inspect', image], { stdio: 'ignore', timeout: DOCKER_COMMAND_TIMEOUT_MS }).status !== 0) {
      note(output, `Pulling the Playwright ${version} image ${image} (first run only)`);
      const pulled = await this.exec(id, ['pull', image], output, undefined, undefined);
      if (pulled !== 0) return pulled;
    }
    const container = this.containerName(id);
    let args: string[];
    try {
      this.checkCheckout();
      args = dockerRunArgs(request, {
        image,
        runtime,
        name: container,
        checkout: this.checkout,
        repo: this.repo,
        resultsDir,
        user: containerUser(),
        hidden: hiddenEntries(this.repo, request.project),
        emptyFile: this.emptyFile,
      });
    } catch (error) {
      note(output, error instanceof Error ? error.message : 'Could not build the container command');
      return 2;
    }
    const kernel = runtime === undefined ? 'shared kernel' : 'gVisor kernel';
    note(output, `Playwright ${version} image ${image}, ${kernel}, no network, read-only checkout with hidden top-level entries emptied; artifacts in ${resultsDir}`);
    return this.exec(id, args, output, container, resultsDir);
  }

  /**
   * Runs `docker` with no shell, streaming its output into the job log. Output
   * past MAX_JOB_LOG_BYTES stops the job and is then drained and dropped, so
   * docker never blocks on a full pipe. With a `resultsDir`, artifacts past
   * their cap stop the job too.
   */
  private exec(
    id: string,
    args: string[],
    output: WriteStream,
    container: string | undefined,
    resultsDir: string | undefined,
  ): Promise<number> {
    return new Promise((done) => {
      const child = spawn(this.docker, args, { stdio: ['ignore', 'pipe', 'pipe'] });
      this.current = { id, child, output, container, stopReason: undefined, stopRetry: undefined };
      const timeout = setTimeout(() => this.cancel(`Timed out after ${JOB_TIMEOUT_MS / 60_000} minutes`), JOB_TIMEOUT_MS);
      const watch = resultsDir === undefined ? undefined : setInterval(() => this.guard('artifacts', () => {
        const overflow = artifactsOverflow(resultsDir);
        if (overflow !== undefined) this.cancel(`Stopped: the job's artifacts ${overflow}`);
      }), RESULTS_CHECK_INTERVAL_MS);
      let logged = 0;
      const capture = (source: Readable) => (chunk: Buffer) => {
        if (output.destroyed || logged >= MAX_JOB_LOG_BYTES) return;
        const room = MAX_JOB_LOG_BYTES - logged;
        logged += Math.min(chunk.length, room);
        if (chunk.length > room) {
          output.write(chunk.subarray(0, room));
          this.cancel(`Stopped: the job wrote more than ${MAX_JOB_LOG_BYTES / (1024 * 1024)} MB of output`);
        } else if (!output.write(chunk)) {
          source.pause();
          output.once('drain', () => source.resume());
        }
      };
      child.stdout.on('data', capture(child.stdout));
      child.stderr.on('data', capture(child.stderr));
      // A failed log never drains, so resume and drop the rest rather than leave docker blocked.
      output.once('error', () => {
        child.stdout.resume();
        child.stderr.resume();
      });
      child.on('error', (error) => note(output, `Could not run docker: ${error.message}`));
      child.on('close', (code) => {
        clearTimeout(timeout);
        clearInterval(watch);
        clearInterval(this.current?.stopRetry);
        this.current = undefined;
        done(code ?? 1);
      });
    });
  }

  /**
   * Keeps the newest jobs, at most KEPT_JOBS of them and MAX_KEPT_BYTES in
   * total, and deletes the rest; the job that just finished is always kept.
   */
  private prune(justFinished: string): void {
    const jobs = readdirSync(this.jobsDir).filter((name) => ID_PATTERN.test(name)).map((id) => this.keptJob(id));
    for (const id of jobsToPrune(jobs, justFinished)) rmSync(join(this.jobsDir, id), { force: true, recursive: true });
  }

  /** A job folder's finish time and size, from its runner-written result, or measured when the job never finished. */
  private keptJob(id: string): KeptJob {
    const folder = join(this.jobsDir, id);
    try {
      const result = JSON.parse(readFileSync(join(folder, 'result.json'), 'utf8')) as unknown;
      if (isRecord(result) && typeof result.diskBytes === 'number' && typeof result.finishedAt === 'number') {
        return { id, finishedAt: result.finishedAt, bytes: result.diskBytes };
      }
    } catch {
      // No result yet, so measure the folder instead.
    }
    const usage = folderUsage(folder, MAX_JOB_ENTRIES);
    const bytes = usage.entries > MAX_JOB_ENTRIES || usage.unreadable > 0 ? Number.POSITIVE_INFINITY : usage.bytes;
    return { id, finishedAt: lstatSync(folder).mtimeMs, bytes };
  }
}

export type UpdateOutcome = 'current' | 'declined' | 'installed';

/**
 * Replaces the installed runner with the checkout's runner.ts without running
 * any of the checkout's code. The candidate is read once as data and staged in
 * the runner-owned folder; the user confirms its diff, and exactly the staged
 * bytes are installed.
 */
export async function updateInstalledRunner(
  repo: string,
  installed: string,
  confirm: (diff: string) => Promise<boolean>,
): Promise<UpdateOutcome> {
  const candidate = repoRunnerSource(repo);
  if (candidate === undefined) throw new Error(`${RUNNER_SOURCE} in ${repo} is missing or not a small regular file`);
  // JavaScript reads U+2028 as a line break and accepts invisible letters such as
  // U+3164 in names, so a diff could show code as a comment or two names as one.
  // Latin-1 maps each byte to one character, so any non-ASCII byte is caught.
  if (HAS_NOT_PLAIN_ASCII.test(candidate.toString('latin1'))) {
    throw new Error(`${RUNNER_SOURCE} must be plain ASCII, so its diff cannot hide code; remove every other character`);
  }
  if (candidate.equals(readFileSync(installed))) return 'current';
  const diffCommand = findExecutable('diff', [repo]);
  const staged = `${installed}.${randomBytes(4).toString('hex')}.staged`;
  writeFileSync(staged, candidate, { flag: 'wx' });
  try {
    const diff = spawnSync(diffCommand, [
      '-u', '--label', 'installed runner.mts', '--label', `${RUNNER_SOURCE} in the checkout`, '--', installed, staged,
    ], { encoding: 'utf8', maxBuffer: 16 * MAX_RUNNER_BYTES });
    // diff exits 1 when the files differ; anything else means it could not compare them.
    if (diff.status !== 1) throw new Error(`could not diff the runner: ${diff.error?.message ?? `diff exited ${diff.status}`}`);
    if (!await confirm(printable(diff.stdout))) return 'declined';
    renameSync(staged, installed);
    return 'installed';
  } finally {
    rmSync(staged, { force: true });
  }
}

/** The `update` command: asks the user to confirm the diff on their own terminal. */
async function update(repo: string): Promise<number> {
  const installed = installedRunner();
  const outcome = await updateInstalledRunner(repo, installed, async (diff) => {
    if (!process.stdin.isTTY) {
      console.error('The checkout has a changed runner.ts; run update in an interactive terminal to review and confirm it.');
      return false;
    }
    process.stdout.write(diff);
    return confirmOnTerminal('\nInstall exactly the change above?');
  });
  if (outcome === 'current') console.log('The installed runner already matches the checkout.');
  else if (outcome === 'declined') console.log('Not installed.');
  else console.log('Installed. Restart the runner to use it.');
  return outcome === 'declined' ? 1 : 0;
}

/**
 * True when this process runs the installed copy itself, a plain file the agent
 * cannot write, rather than a repo copy or a link to one.
 */
function runsInstalledCopy(): boolean {
  const installed = installedRunner();
  try {
    return lstatSync(installed).isFile() && realpathSync(fileURLToPath(import.meta.url)) === realpathSync(installed);
  } catch {
    return false;
  }
}

/** Dispatches `update --repo` or serving `--repo`; resolves to the process exit code. */
async function main(argv: string[]): Promise<number> {
  if (!runsInstalledCopy()) {
    console.error([
      `The runner runs only as ${installedRunner()}, never as a repo copy the agent could have changed.`,
      'To install it, follow "End-to-end tests for coding agents" in README.md: copy runner.ts there with',
      'the command it gives, then review that copy before you start it.',
    ].join('\n'));
    return 2;
  }
  if (process.getuid?.() === 0) {
    console.error('Run the runner as your own user, not as root.');
    return 2;
  }
  const repoFlag = argv.indexOf('--repo');
  const repoArg = repoFlag === -1 ? undefined : argv[repoFlag + 1];
  if (repoArg === undefined) {
    console.error(`Usage: node "${installedRunner()}" [update] --repo <path to hyper checkout>`);
    return 2;
  }
  const repo = realpathSync(resolve(repoArg));
  const missingProjects = Object.values(PROJECTS)
    .map(({ directory }) => `${directory}/playwright.config.ts`)
    .filter((config) => !existsSync(join(repo, config)));
  if (missingProjects.length > 0) {
    console.error(`${repo} is missing supported Playwright config(s): ${missingProjects.join(', ')}`);
    return 2;
  }
  // A relative PATH entry resolves against the working directory, so leave the checkout.
  process.chdir(realpathSync(runnerHome()));
  if (argv[0] === 'update') return update(repo);
  let docker: string;
  try {
    docker = findExecutable('docker', [repo]);
  } catch (error) {
    console.error(`${describeError(error)}; install Docker, or put its folder on PATH`);
    return 2;
  }
  return await new Runner(repo, docker).start() ? 0 : 1;
}

if (process.argv[1] !== undefined && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  process.exitCode = await main(process.argv.slice(2));
}
