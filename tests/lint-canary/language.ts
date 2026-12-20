// @ts-nocheck Canary: each statement is a deliberate violation (see scripts/verify/code/lint-canary.ts).
declare const n: number;
declare const obj: { a: () => void; hasOwnProperty: (key: string) => boolean };
declare const list: number[];

for (let i = 0; i < 10; i--) {
  n;
}
export const array = new Array(1, 2, 3);
new Promise(async (resolve) => {
  resolve(1);
});
switch (n) {
  case 1:
    let declared = 1;
    break;
}
if (n === -0) n;
let assigned;
// prettier-ignore
if (assigned = n) n;
export const constantBinary = +n == null;
if (true) n;
export const control = /\x1f/;
debugger;
var legacy = 1;
if (n) n;
else if (n) n;
switch (n) {
  case 1:
    break;
  case 1:
    break;
}
if (n) {
}
export const emptyClass = /[]/;
const {} = obj;
class EmptyStatic {
  static {}
}
try {
  n;
} catch (caught) {
  caught = 1;
}
if (!!n) n;
switch (n) {
  case 1:
    n++;
  case 2:
    break;
}
Object = null;
export const invalid = new RegExp("[");
export const irregular = `a b`;
export const lossy = 9007199254740993;
export const misleading = /[👍]/;
obj.hasOwnProperty("a");
export const spaces = /a   b/;
n = n;
function shadow(undefined) {
  return undefined;
}
export const sparse = [1, , 2];
let unassigned: string;
console.log(unassigned);
// prettier-ignore
const multiline = obj
(1);
function finalizes() {
  try {
    n;
  } finally {
    return 1;
  }
}
(obj?.a)();
n + 1;
label: n++;
class PrivateUnused {
  #hidden = 1;
}
const unusedVariable = 1;
let overwritten = 1;
overwritten = 2;
console.log(overwritten);
export const backreference = /(?:(a)|b\1)/;
try {
  n;
} catch (rethrown) {
  throw rethrown;
}
class UselessConstructor {
  constructor() {}
}
export const escape = "\d";
let reassignable = 1;
console.log(reassignable);
function restParameters() {
  return arguments;
}
Math.max.apply(Math, list);
try {
  n;
} catch (original) {
  throw new Error("lost the cause");
}
function* generator() {
  return 1;
}
export const compareNaN = n === NaN;
export const wrongTypeof = typeof n === "strnig";
export const isNaNIndex = list.indexOf(NaN);
try {
  n;
} catch (ignored) {}
