// Where everything is, worked out from this file's own place, so the project runs from any folder.
// build/ is git-ignored: the design file, its pictures and the live captures can all be made again.
import { fileURLToPath } from "node:url";

const here = (path) => fileURLToPath(new URL(path, import.meta.url));
export const REPO = here("..");
export const tool = (name) => here("./tools/" + name);
export const out = (name) => here("./build/" + name);
export const DESIGN = out("foliodash.figcraft");
/** One folder per screen, holding <screen>-live.svg from `npm run capture:svg -- all pair pair --style=live`. */
export const LIVE = out("live");
export const EDITED = out("edited/");
