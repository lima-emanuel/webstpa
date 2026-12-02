import { releaseProxy, wrap, type Remote } from 'comlink';
import type { WorkerApi } from './worker';

export type WorkspaceStatus = 'starting' | 'ready' | 'busy' | 'moved' | 'unavailable';
const tabId = () => globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2);
type Message = { type: 'REQUEST_TAKEOVER' | 'TAKEOVER_ACK'; requesterId: string };

export class WorkspaceConnection {
  private worker?: Worker;
  private proxy?: Remote<WorkerApi>;
  private channel?: BroadcastChannel;
  private lease?: Promise<void>;
  private release?: () => void;
  private pending = new Set<Promise<unknown>>();
  private handoff = false;
  private opening = false;
  private disposed = false;
  private closed = false;
  private readonly id = tabId();
  private readonly lock: string;

  constructor(private readonly scope: string, private notify: (status: WorkspaceStatus, message?: string) => void) {
    this.lock = `webstpa-opfs:${scope}`;
    if ('BroadcastChannel' in window) {
      this.channel = new BroadcastChannel(`webstpa-db-lock:${this.scope}`);
      this.channel.addEventListener('message', (event: MessageEvent<Message>) => {
        const { type, requesterId } = event.data ?? {};
        if (type === 'REQUEST_TAKEOVER' && requesterId !== this.id && this.proxy && !this.handoff && !this.opening) {
          void this.yieldTo(requesterId);
        }
      });
    }
  }

  async connect(waitForRelease = false): Promise<boolean> {
    if (this.opening || this.disposed) return false;
    if (!navigator.locks || !navigator.storage?.getDirectory || !this.channel) {
      this.notify('unavailable', 'Persistent browser storage and tab locking are required. Try a regular browser window.');
      return false;
    }
    this.opening = true;
    this.handoff = false;
    let result!: (value: boolean) => void;
    const connected = new Promise<boolean>((resolve) => { result = resolve; });
    const waiting = waitForRelease ? new AbortController() : undefined;
    const timeout = waiting ? setTimeout(() => waiting.abort(), 5_000) : undefined;
    const options = waiting ? { signal: waiting.signal } : { ifAvailable: true };
    const lease = navigator.locks.request(this.lock, options, async (lock) => {
      clearTimeout(timeout);
      if (!lock || this.disposed) {
        if (!this.disposed) this.notify('busy');
        result(false);
        return;
      }
      const keep = new Promise<void>((resolve) => { this.release = resolve; });
      try {
        this.worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
        this.proxy = wrap<WorkerApi>(this.worker);
        const worker = this.worker;
        let timer: ReturnType<typeof setTimeout> | undefined;
        try {
          await Promise.race([
            this.proxy.open(`/webstpa/${encodeURIComponent(this.scope)}`),
            new Promise<never>((_, reject) => {
              worker.addEventListener('error', () => reject(new Error('The database worker could not start.')), { once: true });
              timer = setTimeout(() => reject(new Error('The database worker did not respond.')), 15_000);
            })
          ]);
        } finally {
          clearTimeout(timer);
        }
        if (this.disposed) {
          result(false);
          return;
        }
        void navigator.storage.persist?.().catch(() => undefined);
        result(true);
        await keep;
      } catch (error) {
        if (error instanceof Error &&
            (error.name === 'NoModificationAllowedError' || error.message.includes('NoModificationAllowedError'))) this.notify('busy');
        else this.notify('unavailable', error instanceof Error ? error.message : 'Unable to open persistent storage.');
        result(false);
      } finally {
        this.terminate();
      }
    }).catch((error: unknown) => {
      clearTimeout(timeout);
      if (waiting?.signal.aborted) this.notify('busy');
      else this.notify('unavailable', error instanceof Error ? error.message : 'Unable to lock persistent storage.');
      result(false);
    });
    this.lease = lease;
    try {
      const opened = await connected;
      if (!opened) await lease;
      return opened;
    } finally {
      this.opening = false;
      if (this.proxy && !this.disposed) this.notify('ready');
    }
  }

  run<T>(operation: (api: Remote<WorkerApi>) => Promise<T>): Promise<T> {
    if (!this.proxy || this.handoff || this.disposed || this.opening || this.closed) {
      return Promise.reject(new Error('This tab does not own the local workspace.'));
    }
    const pending = operation(this.proxy);
    this.pending.add(pending);
    pending.then(() => this.pending.delete(pending), () => this.pending.delete(pending));
    return pending;
  }

  private terminate() {
    this.proxy?.[releaseProxy]();
    this.worker?.terminate();
    this.proxy = undefined;
    this.worker = undefined;
    this.release = undefined;
  }

  private async yieldTo(requesterId: string) {
    this.handoff = true;
    await Promise.allSettled(this.pending);
    try {
      await this.proxy?.close();
      this.closed = true;
    } catch {
      this.notify('ready', 'The workspace could not be handed off.');
      this.handoff = false;
      return;
    }
    this.worker?.terminate();
    this.release?.();
    await this.lease;
    this.closed = false;
    this.notify('moved');
    this.channel?.postMessage({ type: 'TAKEOVER_ACK', requesterId } satisfies Message);
  }

  async takeOver() {
    if (!this.channel || this.opening || this.disposed) return false;
    const channel = this.channel;
    if (await this.connect()) return true;
    const acknowledged = new Promise<boolean>((resolve) => {
      const finish = (received: boolean) => {
        clearTimeout(timer);
        channel.removeEventListener('message', receive);
        resolve(received);
      };
      const receive = (event: MessageEvent<Message>) => {
        if (event.data?.type === 'TAKEOVER_ACK' && event.data.requesterId === this.id) finish(true);
      };
      const timer = setTimeout(() => finish(false), 3_000);
      channel.addEventListener('message', receive);
      channel.postMessage({ type: 'REQUEST_TAKEOVER', requesterId: this.id } satisfies Message);
    });
    // Some engines deliver the ACK before the browser's lock broker makes
    // the released lease visible to another tab. Queue rather than steal it.
    return this.connect(await acknowledged);
  }

  dispose() {
    this.disposed = true;
    this.channel?.close();
    this.release?.();
  }
}
