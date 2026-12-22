const ISIN_SHAPE = /^[A-Z]{2}[A-Z0-9]{9}[0-9]$/;

/**
 * Returns the canonical ISIN (trimmed, upper case) or null when the value is
 * malformed or its check digit is wrong. Identity is the validated ISIN.
 */
export function parseIsin(raw: string): string | null {
  const candidate = raw.trim().toUpperCase();
  if (!ISIN_SHAPE.test(candidate)) return null;

  // ISO 6166: expand each letter to two digits (A = 10 ... Z = 35), then apply
  // the Luhn check over the whole digit string.
  let digits = "";
  for (const character of candidate) {
    digits += character >= "A" ? String(character.charCodeAt(0) - 55) : character;
  }
  let sum = 0;
  let double = false;
  for (let index = digits.length - 1; index >= 0; index--) {
    const value = (digits.charCodeAt(index) - 48) * (double ? 2 : 1);
    sum += value > 9 ? value - 9 : value;
    double = !double;
  }
  return sum % 10 === 0 ? candidate : null;
}

const NAME_ID = /^NAME-[0-9A-F]{16}$/;

/**
 * The identity of a fund that has no ISIN (FIN-1): a fixed-length code made from its name, ignoring capitals and
 * spacing, so the same name on a later statement is the same fund. It is safe in a cell, an address and an element id.
 */
export function nameFundId(name: string): string {
  // FNV-1a, 64 bit: short and stable. It tells names apart and is not a security measure.
  let hash = 0xcbf29ce484222325n;
  for (const byte of new TextEncoder().encode(name.normalize("NFC").trim().replace(/\s+/g, " ").toUpperCase()))
    hash = BigInt.asUintN(64, (hash ^ BigInt(byte)) * 0x100000001b3n);
  return `NAME-${hash.toString(16).toUpperCase().padStart(16, "0")}`;
}

/** A fund identity as it is stored and passed around: a valid ISIN or a name code. Null otherwise. */
export function parseFundId(raw: string): string | null {
  const candidate = raw.trim().toUpperCase();
  return NAME_ID.test(candidate) ? candidate : parseIsin(candidate);
}

/**
 * The identity of a fund as entered or read: the ISIN when one is given, its name code when the ISIN is left empty.
 * Null when something was given and it is wrong, so a mistyped ISIN is never silently replaced by the name.
 */
export function fundIdFor(isin: string, name: string): string | null {
  return isin.trim() === "" ? nameFundId(name) : parseFundId(isin);
}

/** The ISIN to show for a fund, or null when it has none. */
export function shownIsin(id: string): string | null {
  return NAME_ID.test(id) ? null : id;
}
