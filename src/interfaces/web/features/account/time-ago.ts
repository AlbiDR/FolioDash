import { countOf } from "../../presentation/count-text";

/** A plain-words age such as "just now" or "3 hours ago". Display only. */
export function describeAge(now: number, then: number): string {
  const seconds = Math.max(0, Math.floor((now - then) / 1000));
  if (seconds < 60) return "just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${countOf(minutes, "minute")} ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${countOf(hours, "hour")} ago`;
  const days = Math.floor(hours / 24);
  return `${countOf(days, "day")} ago`;
}
