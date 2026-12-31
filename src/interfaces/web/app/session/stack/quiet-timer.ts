import type { SessionCore } from "./session-core";

/** Long enough for a burst of reads or saves to be over. */
const QUIET_MILLISECONDS = 1500;

/**
 * Work that follows a quiet moment: it starts once nothing has asked for it for a while, and counts as background work of
 * the session from then on. Every request starts the wait again, so a burst of them leads to one piece of work.
 */
export class QuietTimer {
  private readonly core: SessionCore;
  private readonly work: () => Promise<unknown>;
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor(core: SessionCore, work: () => Promise<unknown>) {
    this.core = core;
    this.work = work;
  }

  /** Waits for a quiet moment, from now. */
  restart(): void {
    this.cancel();
    this.timer = setTimeout(() => {
      this.timer = null;
      this.core.later(this.work());
    }, this.core.deps.quietMilliseconds ?? QUIET_MILLISECONDS);
  }

  /** Does the work now if it was waiting, and nothing otherwise. */
  async finish(): Promise<void> {
    if (this.timer === null) return;
    this.cancel();
    await this.work();
  }

  /** The work is not wanted any more. */
  cancel(): void {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
  }
}
