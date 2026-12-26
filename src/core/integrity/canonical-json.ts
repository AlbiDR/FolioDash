/**
 * JSON with object keys in sorted order, so the same value always produces the
 * same text and therefore the same checksum, whatever order it was built in.
 * Only plain JSON data is accepted; anything else is a programming error.
 */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value === "string" || typeof value === "boolean") return JSON.stringify(value);
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new Error("A non-finite number cannot be written as JSON.");
    return JSON.stringify(value);
  }
  // The text is joined as it goes: a list of parts for every object and array costs more than the text itself.
  if (Array.isArray(value)) {
    let text = "[";
    let separator = "";
    for (const entry of value as readonly unknown[]) {
      text += separator + canonicalJson(entry);
      separator = ",";
    }
    return `${text}]`;
  }
  if (typeof value === "object") {
    const record = value as Record<string, unknown>;
    let text = "{";
    let separator = "";
    for (const key of Object.keys(record).sort()) {
      const entry = record[key];
      if (entry === undefined) throw new Error(`The property ${key} is undefined and cannot be written as JSON.`);
      text += `${separator}${JSON.stringify(key)}:${canonicalJson(entry)}`;
      separator = ",";
    }
    return `${text}}`;
  }
  throw new Error("This value cannot be written as JSON.");
}
