import { type Motion, timingFrom } from "../../motion/animate";

/** The sign looks the same after half a turn, so it may come to rest at every one. */
const HALF = 180;
/** It winds back a little before it sets off. */
const WIND = 60;
/** Then it stands still, however long the action takes (WCAG 2.2.2): what it says is written beside it. */
const ROUNDS = 5;

/** How far round the element is drawn now, in degrees. */
function drawnAngle(sign: Element): number {
  const angle = Number.parseFloat(getComputedStyle(sign).rotate);
  return Number.isFinite(angle) ? angle : 0;
}

/**
 * The turning of a sign that stands for an action: round after round while the action runs, and with its answer on by half
 * and to rest. Always from where the sign is drawn, so a press that comes while it still turns never makes it jump.
 */
export function turnSign(sign: Element, working: boolean, motion: Motion): void {
  const from = drawnAngle(sign);
  const style = getComputedStyle(sign);
  if (!working) {
    const goal = Math.ceil((from + HALF / 2) / HALF) * HALF;
    motion.play(
      sign,
      [{ rotate: `${String(from)}deg` }, { rotate: `${String(goal)}deg` }],
      timingFrom(style, "--time-turn-drawn", "--ease-land"),
    );
    return;
  }
  const wind = timingFrom(style, "--time-state", "--ease-settle");
  // Fast through the middle of each round and easy at its ends, so it has a pulse and not a mechanical spin.
  const round = timingFrom(style, "--time-loop", "--ease-morph");
  const duration = wind.duration + ROUNDS * round.duration;
  const goal = Math.ceil(from / HALF) * HALF + ROUNDS * 2 * HALF;
  const frames: Keyframe[] = [{ rotate: `${String(from)}deg`, easing: wind.easing }];
  for (let done = 0; done <= ROUNDS; done++) {
    const angle = done === ROUNDS ? goal : from - WIND + done * 2 * HALF;
    frames.push({
      rotate: `${String(angle)}deg`,
      easing: round.easing,
      offset: (wind.duration + done * round.duration) / duration,
    });
  }
  motion.play(sign, frames, { duration, easing: "linear" });
}
