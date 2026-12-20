// @ts-nocheck Canary: each statement is a deliberate violation (see scripts/verify/code/lint-canary.ts).
/// <reference path="./language.ts" />
// @ts-ignore
declare const n: number;
declare const key: string;
declare const record: Record<string, number>;
declare const maybe: { x?: { y: number } } | undefined;

enum Duplicate {
  A = 1,
  B = 1,
}
delete record[key];
export type EmptyType = {};
export interface EmptyInterface {}
export const anything: any = 1;
export const doubleBang = maybe!!;
export class OnlyStatic {
  static value = 1;
}
export type VoidUnion = void | string;
export interface MisusedNew {
  new (): MisusedNew;
}
enum Mixed {
  A = 1,
  B = "b",
}
namespace Space {
  export const value = 1;
}
declare const holder: { p?: string };
export const nonNullNullish = holder.p! ?? "a";
export const nonNullChain = maybe?.x!;
export const nonNull = maybe!;
export const required = require("node:fs");
export class Aliasing {
  method() {
    const self = this;
    return self;
  }
}
export function constrained<T extends unknown>(value: T): T {
  return value;
}
export interface Merged {
  a: number;
}
export class Merged {
  b = 1;
}
export let fn: Function;
export let wrapper: String;
export const literal = "a" as "a";
enum Computed {
  A = n,
}
module Legacy {
  export const value = 1;
}
export class Pair {
  get value(): string {
    return "";
  }
  set value(input: number) {}
}
export function overloaded(a: string): void;
export function overloaded(a: number): void;
export function overloaded(a: unknown): void {}
export class Chained {
  method(): Chained {
    return this;
  }
}
export const reduced = [1].reduce((acc, item) => acc.concat(item), [] as number[]);
