# 66. E2e runs in a container jail

**Decision.** Agents run Hyper specs with `pnpm run test:e2e:sandboxed` and Auto specs with `pnpm run test:e2e:auto:sandboxed`; both run Playwright in the official Playwright Linux image, started by a trusted runner outside the agent sandbox.
The runner, [scripts/e2e-runner/runner.ts](../../../../scripts/e2e-runner/runner.ts), runs only as `~/.hyper-e2e/runner.mts`.
The user copies it there with a command from the README that refuses a link or a non-ASCII byte, reviews that copy and starts it in their own terminal.
The agent asks for a run by writing a request file into `.e2e-queue/requests/`; the client, [scripts/e2e-runner/client.ts](../../../../scripts/e2e-runner/client.ts), then streams the job log and exits with its code.
A request carries a fixed project key (`hyper` or `auto`), specs, grep, repeat count, workers and an alternative build under `output/`; the runner validates every field before mapping it onto fixed `docker` and `playwright` arguments, with no shell.
The container has no network, a read-only checkout, a read-only root filesystem, no capabilities, `no-new-privileges`, a memory cap and a non-root user: the user's own ids, or `1000:1000` where the host has none.
The runner uses a trusted Playwright version for each supported workspace and runs only images listed in its `PINNED_IMAGES` table, by the multi-platform digest of `mcr.microsoft.com/playwright:v<version>-noble`.
When Docker lists gVisor's `runsc` runtime, the runner runs every container under it; otherwise it says at startup and in each job log that the container shares the kernel of Docker's VM.
Without gVisor, the runner refuses jobs while Docker's runc predates 1.2.8, 1.3.3 or 1.4.0-rc.3, the releases that fixed the November 2025 mount races (CVE-2025-31133, CVE-2025-52565 and CVE-2025-52881).
On Linux without Docker Desktop, it also warns at startup while Docker runs as root with neither rootless mode nor user namespaces.
The hidden entries at the checkout's top level and in the selected project folder (`extensions/hyper` or `extensions/auto`), except that project's `.wxt`, are covered: folders by an empty tmpfs the container user cannot write, and files by a runner-owned empty file, mounted read-only.
Playwright runs from the selected project folder and uses that workspace's local CLI and extension-path environment variable; the job is refused when the project folder is reached through a symlink, so no masking mount can land outside the checkout.
The runner records the checkout folder's device and inode at startup, and checks before each job and again after it that the checkout path is still that folder and no link.
A job queued while it is not is rejected, and a job during which it changed has its artifacts deleted, fails, and makes the runner warn in its own terminal.
On macOS, while Docker Desktop shares more of the Mac with its VM than the checkout and `~/.hyper-e2e/repos`, the runner asks at startup on its own terminal whether to serve anyway, serves nothing without a yes, and repeats the warning before each job.
It also warns when Docker Desktop does not share one of those folders.
Its only writable mount is a fresh job folder under `~/.hyper-e2e/repos`, which also holds the log and result.
Each job is stopped after an hour, 64 MB of output, or 2 GB or 50,000 files of artifacts, which are then deleted.
Inside the container, Playwright runs under `timeout`, so a container ends itself shortly after that hour even when no runner is left to stop it.
After each job the runner kills the container by name, then deletes every symlink, named pipe, socket and device in the artifacts, clears setuid and setgid bits, and makes every artifact folder readable, so nothing in them points at a host file or resists deletion.
An artifact folder the runner cannot read counts as past the cap, so its artifacts are deleted.
Finished jobs are pruned by finish time, never the job that just finished, past 30 jobs or 10 GB in total.
The runner logs agent text escaped and on one short line, so a request can neither fill the disk, fake a runner message nor stop the runner.
A spec path longer than 200 characters is refused, and the runner's log shows only the first spec, cut to 80 characters, so a long request cannot scroll a runner warning out of view.
Each container carries a label for its checkout and a name that includes it, so a restarted runner stops any container its predecessor left running, retrying every 10 seconds while Docker is down, and a stop is retried until docker exits.
Closing the runner's terminal, Ctrl+C, Ctrl+\ and `kill` all stop the running container before the runner exits.
The runner finds `docker` and `diff` only through absolute `PATH` entries outside the checkout, by their real paths, and runs from `~/.hyper-e2e`, so a relative `PATH` entry such as `node_modules/.bin` cannot make it run a checkout file.
The runner only reads the checkout and writes only under `~/.hyper-e2e`, which the agent sandbox can read but must not be able to write.
`pnpm run test:e2e` and `test:e2e:quiet` still run Chromium natively, for the user's own terminal.

**Why.** On macOS, Chromium registers a Mach rendezvous port with `bootstrap_check_in`, which needs the Seatbelt `mach-register` permission.
VS Code's agent sandbox has no setting that grants it, and a sandboxed process cannot apply another Seatbelt profile, so Chromium can never start inside the agent sandbox.
Running e2e outside the sandbox let agent-written test code run with all the user's privileges, so a prompt injection in a spec, a fixture or `node_modules` could reach the whole machine.
Giving the agent the Docker socket instead would hand it root in the Docker VM, every shared host folder and the open network.
The runner keeps that power on the trusted side and exposes only a validated request.
Running the checkout's copy of the runner, even just to install it, would run bytes the agent can change between the user's review and the run.
No check inside that copy helps, since the agent can delete the check, so the user reviews a copy the agent cannot write, and that copy refuses to run from anywhere else.
The install command reads with `O_NOFOLLOW` and refuses hard links, so a planted link cannot copy a host secret into the readable runner folder.
A Linux container works the same on macOS, Windows (WSL2) and Linux, which a macOS-only Seatbelt profile would not.
The runner never writes into the checkout, so a symlink the agent plants there cannot redirect a write or a bind mount onto the user's files.
Hidden top-level entries such as `.git` and `.env` are where tokens and credentials usually live, and test code, including a compromised dependency, has no need for them.
The runner mounts the whole checkout once and covers those entries, rather than mounting only chosen entries, because Docker follows a symlink at a mount's source on the host, so the agent could swap a chosen folder for a link to any host folder between the check and the mount.
Symlinks inside the mounted checkout resolve inside the container, so they reach no host file and are left alone.
A hidden name that cannot be written safely into a `--mount` option, or more than 64 of them, refuses the job.
Docker Desktop's file sharing decides what of the Mac its VM can see at all, so it bounds what a container escape could reach, and the default shares every home folder.
Jobs mount only `~/.hyper-e2e/repos`, never all of `~/.hyper-e2e`, so the VM need not see the installed runner, which a container that escaped into the VM could otherwise rewrite to run on the Mac the next time the user starts it.
The agent sandbox can usually write the checkout's parent folder, so it can swap the checkout for a link to any host folder, and Docker follows a link at a mount's source.
Copying the checkout to a runner-owned snapshot would not close that, since a copy on the host follows the same paths and could copy a host secret into a readable folder; checking the folder's identity before and after each job keeps the mount narrow and catches a swap.
The checkout is agent-writable, and the masking mounts for its hidden entries land inside it, which is the precondition of the runc mount races, so an unpatched runc is refused rather than just reported.
A container can write symlinks and named pipes into its writable mount, and a link left there would point the user, or a later tool reading the artifacts, at a host file.
The image version is fixed in the trusted project map rather than taken from an agent-editable package manifest, so the agent cannot pick an old official image or trigger a 2 GB pull per version until the disk fills; a tag can also be re-pointed by whoever controls the registry.
A digest names exact bytes, and the table lives in `runner.ts`, so a new image runs only after the user reviews it through `update`.
The default runtime, runc, shares one Linux kernel between every container, so a kernel or runc bug is a container escape; gVisor answers the container's system calls with its own user-space kernel, which removes most of that surface.
It is used when present rather than required, since Docker Desktop offers no supported way to install it.
The checkout files it does read (requests, the `@playwright/test` manifest and `runner.ts`) are refused when they are symlinks, hard links or named pipes, and its errors never quote them, so a planted link cannot leak a host file into the job log and a planted pipe cannot stall the runner.
The request folder is checked for symlinks before and after each read, so swapping it for a link can at most point one read, for an instant, at a file named like a request, whose content is never logged.
Updating the runner never runs checkout code: running a repo script through `npm` would also run its `pre` and `post` scripts and apply the repo's `.npmrc`, and `git log` honours a repo-configured pager, all of which the agent can edit.
Specs route their sites with `context.route`, so they need no network; `music-real.spec.ts`, which needs the real internet, skips itself when `HYPER_E2E_OFFLINE` is set.

**Cost.** The user must install the runner, keep it running and keep Docker running; the client says so when the runner is missing.
The first run pulls the Playwright image, about 2 GB, and each run starts a container.
Chromium renders with Linux fonts, so a spec that depends on exact text metrics can differ from Edge on macOS.
A changed `runner.ts` takes effect only when the user runs `node ~/.hyper-e2e/runner.mts update --repo <checkout>`, which reads the checkout's copy as data, refuses it unless it is plain ASCII, shows its diff with every other character escaped, and installs exactly the bytes the user confirmed.
The installed copy is named `.mts` so Node loads it as a module whatever `package.json` sits above `~/.hyper-e2e`.
The ASCII rule exists because JavaScript treats U+2028 as a line break and accepts invisible letters such as U+3164 in names, so a diff could otherwise show code as a comment or two names as one.
The runner warns in its own terminal before each job while the checkout's copy differs, and the client repeats the warning.
If the agent sandbox is ever granted write access to `~/.hyper-e2e`, agent code could tamper with the runner, so the client warns whenever that folder is writable.
Only hidden entries at the top level and in the project folder are covered, so a secret in a hidden file deeper in the checkout stays visible to test code.
Covering them hides nothing from the agent itself, which can read the checkout in its sandbox; it keeps them from test code and from job artifacts.
Limiting Docker Desktop's file sharing is the user's step, since the runner only reads Docker Desktop's settings and never changes them.
Upgrading either workspace's `@playwright/test` needs its trusted project version updated, a new `PINNED_IMAGES` entry and an `update`; the user should check the digest with `docker buildx imagetools inspect` before confirming.
Without gVisor, an unpatched kernel or runc bug remains the main way out of the container, so Docker must be kept up to date.
The default Docker Desktop file sharing now makes the runner ask before serving, until the user narrows it.
On native Linux Docker, a checkout swapped in the instant between the check and the mount is caught only after the job, so its job log may already have shown a host file; Docker Desktop on macOS mounts through its own file sharing, which bounds what such a swap could reach.
The artifact cap can still be passed by what a job writes within one 2-second check, and the runner then deletes the artifacts.
When the runc version cannot be read, the runner notes it once and runs the job.
