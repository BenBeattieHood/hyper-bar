import { spawnSync } from 'node:child_process';
import { chmodSync, linkSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { requestFromArgs } from './client.ts';
import {
  GVISOR_RUNTIME,
  PINNED_IMAGES,
  PROJECT_DIR,
  PROJECTS,
  type E2eProject,
  RUNNER_SOURCE,
  dockerRunArgs,
  fileSharingGaps,
  findExecutable,
  folderUsage,
  hiddenEntries,
  jobsToPrune,
  listsGvisor,
  parseRequest,
  playwrightImage,
  printable,
  readUntrustedFile,
  runcIsPatched,
  sanitizeArtifacts,
  updateInstalledRunner,
} from './runner.ts';

const id = '1765000000000-abcd1234';
const SECRET = 'ghp_secretTokenValue';
const folders: string[] = [];

/** A scratch folder with the given files, removed after the test. */
function scratch(files: Record<string, string> = {}): string {
  const root = mkdtempSync(join(tmpdir(), 'hyper-e2e-test-'));
  folders.push(root);
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  }
  return root;
}

afterEach(() => {
  for (const folder of folders.splice(0)) rmSync(folder, { force: true, recursive: true });
});

const container = {
  image: 'image',
  name: 'name',
  checkout: '0123456789abcdef',
  repo: '/repo',
  resultsDir: '/results-dir',
  user: '501:20',
  hidden: { folders: [], files: [] },
  emptyFile: '/empty',
};

describe('e2e runner requests', () => {
  it('accepts specs, line suffixes and every supported option', () => {
    expect(requestFromArgs([
      './tests/e2e/split-view.spec.ts', 'tests/e2e/tab-close-undo.spec.ts:42',
      '-g', 'closes', '--repeat-each=3', '-j', '2', '--extension', 'output\\control-e2e\\',
    ], id)).toEqual({
      id,
      project: 'hyper',
      specs: ['tests/e2e/split-view.spec.ts', 'tests/e2e/tab-close-undo.spec.ts:42'],
      grep: 'closes',
      repeatEach: 3,
      workers: 2,
      extensionDir: 'output/control-e2e',
    });
    expect(requestFromArgs(['--project', 'auto', 'tests/e2e/files.spec.ts'], id)).toEqual({
      id,
      project: 'auto',
      specs: ['tests/e2e/files.spec.ts'],
    });
  });

  it.each([
    ['a spec outside tests/e2e', { specs: ['tests/../package.json'] }],
    ['an absolute spec path', { specs: ['/etc/passwd.spec.ts'] }],
    ['a hidden path segment', { specs: ['tests/e2e/../../x.spec.ts'] }],
    ['a spec posing as a flag', { specs: ['--config=evil.ts'] }],
    ['an unknown field', { specs: [], args: ['--headed'] }],
    ['an unsupported project', { project: 'other', specs: [] }],
    ['a control character', { specs: [], grep: 'a\nb' }],
    ['a C1 control sequence introducer', { specs: [], grep: 'a\u009b2Kb' }],
    ['a bidi override', { specs: [], grep: 'a\u202eb' }],
    ['a line separator', { specs: [], grep: 'a\u2028b' }],
    ['an invisible letter', { specs: [], grep: 'a\u3164b' }],
    ['a fractional count', { specs: [], repeatEach: 1.5 }],
    ['too many workers', { specs: [], workers: 64 }],
    ['an extension outside output/', { specs: [], extensionDir: 'output/../..' }],
    ['a spec too long to log', { specs: [`tests/e2e/${'a'.repeat(200)}.spec.ts`] }],
  ])('rejects %s', (_name, fields) => {
    expect(() => parseRequest({ id, ...fields })).toThrow();
  });

  it('rejects options the runner does not map', () => {
    expect(() => requestFromArgs(['--config', 'evil.ts'], id)).toThrow(/Unsupported option --config/);
  });

  it('keeps a grep that looks like a flag a single value', () => {
    const args = dockerRunArgs(requestFromArgs(['-g', '--headed'], id), container);
    expect(args).toContain('--grep=--headed');
    expect(args).not.toContain('--headed');
  });

  it('runs the container without network, capabilities, spare memory, root or a writable checkout', () => {
    const args = dockerRunArgs(parseRequest({ id, specs: [] }), container).join(' ');
    expect(args).toContain('--network none');
    expect(args).toContain('--read-only');
    expect(args).toContain('--cap-drop ALL');
    expect(args).toContain('--security-opt no-new-privileges');
    expect(args).toMatch(/--memory (\S+) --memory-swap \1 /);
    expect(args).toContain('--user 501:20');
    expect(args).toContain('--label hyper-e2e.checkout=0123456789abcdef');
    expect(args).toContain('type=bind,source=/repo,target=/work,readonly');
    expect(() => dockerRunArgs(parseRequest({ id, specs: [] }), {
      ...container, repo: '/repo,target=/,x',
    })).toThrow();
    expect(() => dockerRunArgs(parseRequest({ id, specs: [] }), { ...container, user: '0:0' })).toThrow(/non-root/);
  });

  it('runs Playwright under timeout, so the container ends itself without the runner', () => {
    const args = dockerRunArgs(parseRequest({ id, specs: [] }), container);
    expect(args.slice(args.indexOf('image') + 1, args.indexOf('image') + 5).join(' '))
      .toMatch(/^timeout --kill-after=30s \d+s node$/);
  });

  it('runs containers on runc only with the November 2025 mount-race fixes', () => {
    expect(['1.1.15', '1.2.7', '1.3.2', '1.4.0-rc.2'].map(runcIsPatched)).toEqual([false, false, false, false]);
    expect(['1.2.8', 'v1.3.3', '1.4.0-rc.3', '1.4.0', '2.0.0'].map(runcIsPatched)).toEqual([true, true, true, true, true]);
    expect(runcIsPatched('unknown')).toBeUndefined();
  });

  it('runs the container under gVisor only when Docker lists its runtime', () => {
    expect(listsGvisor('{"io.containerd.runc.v2":{},"runc":{},"runsc":{"path":"/usr/bin/runsc"}}')).toBe(true);
    expect(listsGvisor('{"io.containerd.runc.v2":{},"runc":{}}')).toBe(false);
    expect(listsGvisor('not json')).toBe(false);
    expect(dockerRunArgs(parseRequest({ id, specs: [] }), { ...container, runtime: GVISOR_RUNTIME }).join(' '))
      .toContain('--runtime runsc');
    expect(dockerRunArgs(parseRequest({ id, specs: [] }), container)).not.toContain('--runtime');
  });

  it('empties hidden entries such as .git and .env at the top and in the project, but keeps .wxt and leaves symlinks alone', () => {
    const root = realpathSync(scratch({
      '.env': SECRET,
      '.git/config': SECRET,
      [`${PROJECT_DIR}/.env.local`]: SECRET,
      [`${PROJECT_DIR}/.wxt/tsconfig.json`]: '{}',
      [`${PROJECT_DIR}/package.json`]: '{}',
      'package.json': '{}',
    }));
    symlinkSync('/etc/hosts', join(root, '.link'));
    const hidden = hiddenEntries(root);
    expect(hidden).toEqual({ folders: ['.git'], files: ['.env', `${PROJECT_DIR}/.env.local`] });
    const args = dockerRunArgs(parseRequest({ id, specs: [] }), { ...container, hidden }).join(' ');
    expect(args).toContain('type=tmpfs,target=/work/.git,');
    expect(args).toContain('type=bind,source=/empty,target=/work/.env,readonly');
    expect(args).toContain(`type=bind,source=/empty,target=/work/${PROJECT_DIR}/.env.local,readonly`);
    expect(args).not.toContain('.wxt');
  });

  it('masks Auto workspace secrets while retaining its .wxt directory', () => {
    const autoDir = PROJECTS.auto.directory;
    const root = realpathSync(scratch({
      '.env': SECRET,
      [`${autoDir}/.env.local`]: SECRET,
      [`${autoDir}/.wxt/tsconfig.json`]: '{}',
      [`${autoDir}/package.json`]: '{}',
      [`${PROJECT_DIR}/.hyper-secret`]: SECRET,
    }));
    const hidden = hiddenEntries(root, 'auto');
    expect(hidden).toEqual({ folders: [], files: ['.env', `${autoDir}/.env.local`] });
    const args = dockerRunArgs(parseRequest({ id, project: 'auto', specs: [], extensionDir: 'output/e2e-run-test' }), {
      ...container,
      hidden,
    }).join(' ');
    expect(args).toContain(`--workdir /work/${autoDir}`);
    expect(args).toContain(`AUTO_EXTENSION_PATH=/work/${autoDir}/output/e2e-run-test`);
    expect(args).toContain(`/work/${autoDir}/node_modules/@playwright/test/cli.js`);
    expect(args).not.toContain(`${PROJECT_DIR}/.hyper-secret`);
  });

  it('refuses a hidden name that would break the mount option, without echoing it', () => {
    const root = realpathSync(scratch({ '.a,target=/x': SECRET, [`${PROJECT_DIR}/package.json`]: '{}' }));
    expect(() => hiddenEntries(root)).toThrow(/cannot be masked/);
    expect(() => hiddenEntries(root)).not.toThrow(/target/);
  });

  it.each([
    ['Hyper', PROJECT_DIR, 'hyper'],
    ['Auto', PROJECTS.auto.directory, 'auto'],
  ] as const)('refuses the %s project folder reached through a symlink', (_name, projectDirectory, project) => {
    const elsewhere = realpathSync(scratch({ 'package.json': '{}' }));
    const root = realpathSync(scratch({ 'package.json': '{}' }));
    mkdirSync(join(root, dirname(projectDirectory)), { recursive: true });
    symlinkSync(elsewhere, join(root, projectDirectory));
    expect(() => hiddenEntries(root, project)).toThrow(/real folder/);
  });

  it('runs Hyper Playwright from its workspace with its workspace CLI', () => {
    const args = dockerRunArgs(parseRequest({ id, specs: [], extensionDir: 'output/control-e2e' }), container);
    expect(args.join(' ')).toContain(`--workdir /work/${PROJECT_DIR} `);
    expect(args).toContain(`HYPER_EXTENSION_PATH=/work/${PROJECT_DIR}/output/control-e2e`);
    expect(args).toContain(`/work/${PROJECT_DIR}/node_modules/@playwright/test/cli.js`);
  });
});

describe('e2e runner Docker Desktop file sharing check', () => {
  const mounted = ['/Users/me/code/hyper', '/Users/me/.hyper-e2e'];

  it('flags the default shared folders, which reach far beyond the mounts', () => {
    expect(fileSharingGaps({}, mounted)).toEqual({
      broad: ['/Users', '/Volumes', '/private', '/tmp', '/var/folders'],
      missing: [],
    });
  });

  it('accepts sharing only the mounted folders and reports ones it would deny', () => {
    expect(fileSharingGaps({ FilesharingDirectories: [...mounted, '/Users/me/code/hyper/'] }, mounted))
      .toEqual({ broad: [], missing: [] });
    expect(fileSharingGaps({ FilesharingDirectories: ['/Users/me/.hyper-e2e'] }, mounted))
      .toEqual({ broad: [], missing: ['/Users/me/code/hyper'] });
  });
});

describe('e2e runner reads of checkout files', () => {
  it('refuses symlinks and hard links, which could point at a host secret', () => {
    const root = scratch({ 'secret.txt': SECRET, 'plain.txt': 'plain' });
    symlinkSync(join(root, 'secret.txt'), join(root, 'symlink.txt'));
    linkSync(join(root, 'secret.txt'), join(root, 'hardlink.txt'));
    expect(readUntrustedFile(join(root, 'plain.txt'), 100).toString()).toBe('plain');
    expect(() => readUntrustedFile(join(root, 'symlink.txt'), 100)).toThrow('not a small regular file');
    expect(() => readUntrustedFile(join(root, 'hardlink.txt'), 100)).toThrow('not a small regular file');
    expect(() => readUntrustedFile(join(root, 'plain.txt'), 2)).toThrow('not a small regular file');
  });

  it('refuses a named pipe without waiting for a writer', () => {
    const root = scratch();
    expect(spawnSync('mkfifo', [join(root, 'pipe.json')]).status).toBe(0);
    expect(() => readUntrustedFile(join(root, 'pipe.json'), 100)).toThrow('not a small regular file');
  });

  it('measures artifacts without following their symlinks and stops counting past the cap', () => {
    const root = scratch({ 'a/trace.zip': 'x'.repeat(1000), 'a/b/shot.png': 'x'.repeat(500), 'secret.txt': 'x'.repeat(100_000) });
    symlinkSync(join(root, 'secret.txt'), join(root, 'a/link'));
    const usage = folderUsage(join(root, 'a'), 100);
    expect(usage.entries).toBe(4);
    expect(usage.bytes).toBeGreaterThanOrEqual(1500);
    expect(usage.bytes).toBeLessThan(100_000);
    expect(folderUsage(join(root, 'a'), 1).entries).toBe(2);
  });

  it('counts a folder the container made unreadable, whose size it would otherwise miss', () => {
    const root = scratch({ 'hidden/big.bin': 'x'.repeat(1000) });
    chmodSync(join(root, 'hidden'), 0o000);
    expect(folderUsage(root, 100).unreadable).toBe(1);
    chmodSync(join(root, 'hidden'), 0o700);
  });

  it('leaves only plain files and folders in the artifacts, all deletable', () => {
    const root = scratch({ 'secret.txt': SECRET, 'results/a/shot.png': 'png', 'results/locked/trace.zip': 'zip' });
    const results = join(root, 'results');
    symlinkSync(join(root, 'secret.txt'), join(results, 'a/link.png'));
    expect(spawnSync('mkfifo', [join(results, 'pipe')]).status).toBe(0);
    chmodSync(join(results, 'a/shot.png'), 0o4755);
    chmodSync(join(results, 'locked'), 0o000);
    expect(sanitizeArtifacts(results)).toBe(2);
    expect(readdirSync(join(results, 'a'))).toEqual(['shot.png']);
    expect(readdirSync(results).sort()).toEqual(['a', 'locked']);
    expect(lstatSync(join(results, 'a/shot.png')).mode & 0o7777).toBe(0o755);
    expect(readFileSync(join(results, 'locked/trace.zip'), 'utf8')).toBe('zip');
    expect(readFileSync(join(root, 'secret.txt'), 'utf8')).toBe(SECRET);
  });

  it('finds executables only through absolute PATH entries outside the checkout', () => {
    const repo = scratch({ 'node_modules/.bin/docker': '' });
    const tools = scratch({ docker: '' });
    chmodSync(join(repo, 'node_modules/.bin/docker'), 0o755);
    chmodSync(join(tools, 'docker'), 0o755);
    const path = ['node_modules/.bin', join(repo, 'node_modules/.bin'), tools].join(delimiter);
    expect(findExecutable('docker', [repo], path)).toBe(realpathSync(join(tools, 'docker')));
    expect(() => findExecutable('docker', [repo], path.split(delimiter).slice(0, 2).join(delimiter))).toThrow(/outside the checkout/);
  });

  it('prunes by finish time, not by the agent-chosen id, and keeps the job that just finished', () => {
    const jobs = [
      { id: 'zzzzzzzz-old', finishedAt: 1, bytes: 0 },
      { id: 'zzzzzzzz-older', finishedAt: 0, bytes: 0 },
      { id: '1765-new', finishedAt: 3, bytes: 0 },
      { id: '1765-mid', finishedAt: 2, bytes: 0 },
    ];
    expect(jobsToPrune(jobs, '1765-new', 2)).toEqual(['zzzzzzzz-old', 'zzzzzzzz-older']);
    expect(jobsToPrune(jobs, 'zzzzzzzz-older', 1)).toEqual(['1765-new', '1765-mid', 'zzzzzzzz-old']);
    expect(jobsToPrune([...jobs, { id: '1765-huge', finishedAt: 4, bytes: 100 }], '1765-new', 10, 50))
      .toEqual(['1765-huge']);
  });

  it('pins exactly the Playwright version each workspace has installed', () => {
    const checkout = fileURLToPath(new URL('../..', import.meta.url));
    for (const project of Object.keys(PROJECTS) as E2eProject[]) {
      const manifest = join(checkout, PROJECTS[project].directory, 'node_modules/@playwright/test/package.json');
      const installed = (JSON.parse(readFileSync(manifest, 'utf8')) as { version: string }).version;
      expect({ project, version: PROJECTS[project].playwrightVersion }).toEqual({ project, version: installed });
      expect(playwrightImage(project).image).toMatch(/^mcr\.microsoft\.com\/playwright@sha256:[0-9a-f]{64}$/);
    }
    const used = new Set(Object.values(PROJECTS).map(({ playwrightVersion }) => playwrightVersion));
    expect(Object.keys(PINNED_IMAGES).sort()).toEqual([...used].sort());
  });

  it('refuses to mask a hidden entry of a workspace the request did not pick', () => {
    const hidden = { folders: [], files: [`${PROJECTS.auto.directory}/.env`] };
    expect(() => dockerRunArgs(parseRequest({ id, specs: [] }), { ...container, hidden })).toThrow(/cannot be masked/);
    const wxt = { folders: [`${PROJECT_DIR}/.wxt`], files: [] };
    expect(() => dockerRunArgs(parseRequest({ id, specs: [] }), { ...container, hidden: wxt })).toThrow(/cannot be masked/);
  });

  it('makes every character but printable ASCII and line breaks visible', () => {
    expect(printable('a\u001b[2Kb\rc\u009bd\u202ee\u200bf\n\tg\r\n')).toBe('a\\u{1b}[2Kb\\u{d}c\\u{9b}d\\u{202e}e\\u{200b}f\n\tg\r\n');
    expect(printable('// x\u2028y \u3164 \u00ad \u{e0041} \u00e9')).toBe('// x\\u{2028}y \\u{3164} \\u{ad} \\u{e0041} \\u{e9}');
  });
});

describe('e2e runner update', () => {
  const setUp = (candidate: string) => {
    const home = scratch({ 'runner.ts': 'old\n' });
    const repo = scratch({ [RUNNER_SOURCE]: candidate });
    return { home, repo, installed: join(home, 'runner.ts') };
  };

  it('installs exactly the bytes whose diff the user confirmed', async () => {
    const { home, repo, installed } = setUp('new\n');
    let shown = '';
    const outcome = await updateInstalledRunner(repo, installed, async (diff) => {
      shown = diff;
      return true;
    });
    expect(outcome).toBe('installed');
    expect(shown).toContain('-old');
    expect(shown).toContain('+new');
    expect(readFileSync(installed, 'utf8')).toBe('new\n');
    expect(readdirSync(home)).toEqual(['runner.ts']);
  });

  it.each([
    ['a terminal escape', 'new\u001b[1A\n'],
    ['a line separator that hides code in a comment', "// note\u2028console.log('run')\n"],
    ['an invisible letter in a name', 'const a\u3164 = 1;\n'],
  ])('refuses a runner.ts with %s, which its diff could hide', async (_name, candidate) => {
    const { home, repo, installed } = setUp(candidate);
    await expect(updateInstalledRunner(repo, installed, async () => true)).rejects.toThrow(/plain ASCII/);
    expect(readFileSync(installed, 'utf8')).toBe('old\n');
    expect(readdirSync(home)).toEqual(['runner.ts']);
  });

  it('accepts the shipped runner.ts', async () => {
    const { repo, installed } = setUp(readFileSync(join(import.meta.dirname, 'runner.ts'), 'utf8'));
    expect(await updateInstalledRunner(repo, installed, async () => true)).toBe('installed');
  });

  it('leaves the installed runner alone when the user declines or nothing changed', async () => {
    const { home, repo, installed } = setUp('new\n');
    expect(await updateInstalledRunner(repo, installed, async () => false)).toBe('declined');
    expect(readFileSync(installed, 'utf8')).toBe('old\n');
    expect(readdirSync(home)).toEqual(['runner.ts']);
    writeFileSync(installed, 'new\n');
    expect(await updateInstalledRunner(repo, installed, async () => {
      throw new Error('should not ask');
    })).toBe('current');
  });

  it('refuses a runner.ts that links elsewhere', async () => {
    const { repo, installed } = setUp('');
    const secret = join(scratch({ 'secret.txt': SECRET }), 'secret.txt');
    rmSync(join(repo, RUNNER_SOURCE));
    symlinkSync(secret, join(repo, RUNNER_SOURCE));
    await expect(updateInstalledRunner(repo, installed, async () => true)).rejects.toThrow(/not a small regular file/);
    expect(readFileSync(installed, 'utf8')).toBe('old\n');
  });
});
