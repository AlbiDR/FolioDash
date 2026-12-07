/** A parsed JSON object or provider answer, before its fields are checked. */
export type UnknownRecord = Record<string, unknown>;

/** Whether a value is a plain object, so its fields can be read; arrays and null are not. */
export function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** The value as a plain object, or null when it is not one. */
export function asRecord(value: unknown): UnknownRecord | null {
  return isRecord(value) ? value : null;
}
