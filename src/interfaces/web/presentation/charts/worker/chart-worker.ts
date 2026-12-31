import { trialMilliseconds, QUICK_MS } from "../plot/moving-shade";
import { changePainter } from "./change-canvas";
import type { FromWorker, ToWorker } from "./messages";
import { onOwnTimer } from "./own-timer";

/** The part of a worker's own scope this uses. The app is checked with the page's types, which have no worker. */
interface WorkerScope {
  postMessage(message: FromWorker): void;
  onmessage: ((event: MessageEvent<ToWorker>) => void) | null;
}
const scope = globalThis as unknown as WorkerScope;
const now = (): number => performance.timeOrigin + performance.now();

let paint: ReturnType<typeof changePainter> = null;
let stop = (): void => undefined;

scope.onmessage = ({ data }) => {
  if (data.say === "canvas") {
    paint = changePainter(data.canvas);
    return;
  }
  stop();
  if (data.say !== "draw" || paint === null) return;
  const { change, turn } = data;
  const draw = paint;
  let told = false;
  stop = onOwnTimer(() => {
    const at = now();
    draw(change, at);
    if (!told) scope.postMessage({ say: "drawn", turn });
    told = true;
    return at < change.start + change.duration;
  });
};

/** The best of a few, because one held up by something else says nothing about the device. */
const TRIALS = 3;
/** A device that was busy, as it is while the app starts, is asked again, so a chart is not left slow for the whole visit. */
const ROUNDS = 5;
const BETWEEN_ROUNDS_MS = 2000;
const sheet = new OffscreenCanvas(1, 1);
trialMilliseconds(sheet);
function askDevice(rounds: number): void {
  const quick = Math.min(...Array.from({ length: TRIALS }, () => trialMilliseconds(sheet))) < QUICK_MS;
  if (quick) scope.postMessage({ say: "quick" });
  else if (rounds > 1) setTimeout(askDevice, BETWEEN_ROUNDS_MS, rounds - 1);
}
askDevice(ROUNDS);
