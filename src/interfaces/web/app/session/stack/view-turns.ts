/**
 * One writer of the readable expense tab at a time, in the order they asked: the refresh after a save and the
 * organization of the whole workbook both write that tab, and one that started from older records must not overtake a
 * newer one. A turn that fails gives way to the next one as well; a write whose answer was lost can still land later,
 * so whoever reads the result has to report every failure.
 */
export class ViewTurns {
  private last: Promise<unknown> = Promise.resolve();

  run<Result>(work: () => Promise<Result>): Promise<Result> {
    const turn = this.last.then(work);
    this.last = turn.catch(() => undefined);
    return turn;
  }
}
