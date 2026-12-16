type Job = () => void;

let channel: MessageChannel | undefined;
const channelJobs: Job[] = [];

/**
 * Runs `run` in a later task, unclamped, so a long chain of API calls stays
 * fast. Microtasks run between tasks, so an `await` on one answer resumes
 * before the next message arrives, as it does when each is its own IPC message.
 */
function nextTask(run: Job): void {
  const immediate = (globalThis as { setImmediate?: (job: Job) => void }).setImmediate;
  if (immediate) {
    immediate(run);
    return;
  }
  if (!channel) {
    channel = new MessageChannel();
    channel.port1.onmessage = () => channelJobs.shift()?.();
  }
  channelJobs.push(run);
  channel.port2.postMessage(null);
}

/**
 * The browser process's outbox. An API call changes state at once, as the
 * browser would process it before any later call, but its events and its answer
 * reach the extension in a later task and in the order they were sent, so a
 * listener runs before the caller's `await` resumes, as it does in Chromium.
 */
export interface Delivery {
  /** Queues `job` behind everything already sent. */
  send(job: Job): void;
  /** Resolves with `value` once everything sent before it has been delivered. */
  answer<T>(value: () => T): Promise<T>;
  /** Resolves once everything sent so far has been delivered. */
  settled(): Promise<void>;
}

/** Makes the outbox that one fake browser delivers its events and answers through. */
export function createDelivery(): Delivery {
  const jobs: Job[] = [];
  let scheduled = false;
  const runNext = () => {
    const job = jobs.shift();
    if (jobs.length) nextTask(runNext);
    else scheduled = false;
    try {
      job?.();
    } catch (error) {
      console.error('A fake browser listener threw.', error);
    }
  };
  const send = (job: Job) => {
    jobs.push(job);
    if (!scheduled) {
      scheduled = true;
      nextTask(runNext);
    }
  };
  return {
    send,
    answer: (value) => new Promise((resolve, reject) => send(() => {
      try {
        resolve(value());
      } catch (error) {
        reject(error);
      }
    })),
    settled: () => new Promise((resolve) => send(resolve)),
  };
}
