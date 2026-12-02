/** Split an export date from the visual label while keeping the full accessible observation unchanged. */
export function inspectionDate(
  time: number | undefined,
  observation: (time: number) => string,
  detail?: (time: number) => string | null,
): { readonly text: string; readonly detail: string | null } {
  if (time === undefined) return { text: "", detail: null };
  const extra = detail?.(time) ?? null;
  const secondaryDate = extra?.startsWith("exported ") === true ? extra : null;
  const full = observation(time);
  return { text: secondaryDate === null ? full : full.replace(`, ${secondaryDate}`, ""), detail: secondaryDate };
}
