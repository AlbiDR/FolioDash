/**
 * One writer of the readable expense tab at a time, in the order they asked: the refresh after a save and the
 * organization of the whole workbook both write that tab, and the one that started from older records must never land
 * last. A turn that fails gives way to the next one as well.
 */
export class ViewTurns {
  private last: Promise<unknown> = Promise.resolve();

  run<Result>(work: () => Promise<Result>): Promise<Result> {
    const turn = this.last.then(work);
    this.last = turn.catch(() => undefined);
    return turn;
  }
}
