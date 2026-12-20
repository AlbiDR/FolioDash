// @ts-nocheck Canary: each statement is a deliberate violation (see scripts/verify/code/lint-canary.ts).
declare const anyValue: any;
declare const n: number;
declare const flag: boolean;
declare const list: number[];
declare const promise: Promise<number>;
declare function takesString(value: string): void;
declare function returnsVoid(): void;
declare const instance: { method(): void };
/** @deprecated use something else */
declare function old(): void;
enum Colour {
  Red,
  Green,
}

async function awaiting() {
  await 1;
}
delete list[0];
export const baseToString = String({});
export const confusing = returnsVoid();
old();
export type Repeated = string | string;
Promise.resolve(1);
for (const index in list) index;
setTimeout("n", 1);
void returnsVoid();
if (promise) n;
export const spread = { ...Promise.resolve(1) };
export type Redundant = string | "a";
export const literalCompare = flag === true;
const text = "a";
if ({}) text;
export const templated = `${"a"}`;
declare function defaulted<T = string>(): T;
defaulted<string>();
export const assertion = n as number;
export const converted = String("a");
export function unusedParameter<T>(value: string): string {
  return value;
}
takesString(anyValue);
export const assigned: string = anyValue;
anyValue();
export const member = anyValue.x;
export function returnsAny(): string {
  return anyValue;
}
export const negated = -"a";
const { fallback = 1 } = { fallback: 2 };
throw "not an error";
export const rejected = Promise.reject("not an error");
export async function noAwait() {
  return 1;
}
export const plus = n + "a";
export const template = `${n}`;
export async function returnsInTry() {
  try {
    return promise;
  } catch {
    return 0;
  }
}
export const unbound = instance.method;
promise.catch((error) => error);
export const enumAssigned: Colour = n;
export const enumCompared = Colour.Red === 1;
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}
export const point: Point = { x: -1, y: -2 };
type Data = { name: string; value: number };
export type Unexpected = Omit<null | Data, "name">;
