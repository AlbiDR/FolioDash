// Every signed-in state, and where the build puts them: under the signed-out views of the same page.
import { text, later } from "../../file/lib.mjs";
import { screen } from "./parts.mjs";
import { states as yourData } from "./your-data.mjs";
import { states as importing } from "./import.mjs";
import { states as excel } from "./excel.mjs";
import { states as backfill } from "./backfill.mjs";
import { states as history } from "./history.mjs";
import { states as checkpoints } from "./checkpoints.mjs";
import { states as expenses } from "./expenses.mjs";

export const all = [...yourData, ...importing, ...excel, ...backfill, ...history, ...checkpoints, ...expenses];

export const drawSignedIn = (page) => all.filter((s) => s.page === page).map((s) => ({
  titles: ["", ""].map(() => text(null, `Signed in · ${s.title} · mock values`, "lead/semibold", "color/text")), // over the phone and over the desktop
  phone: screen("Phone", 0, s.draw),
  desktop: screen("Desktop", 440, s.draw),
  name: s.title,
}));

/** Sets the states out from `top` down, phone and desktop beside each other. */
export function placeSignedIn({ get, on, id, made, top, x }) {
  let y = top + 240;
  for (const m of made) {
    const set = (ref, more) => ({ command: "node.set", params: { ids: [id(ref)], ...more } });
    later(on, ...m.titles.map((t, i) => set(t, { x: x[i], y: y - 48 })), set(m.phone, { x: x[0], y, name: "Phone · " + m.name }), set(m.desktop, { x: x[1], y, name: "Desktop · " + m.name }));
    const [p, d] = get(on, [id(m.phone), id(m.desktop)]);
    y += Math.max(p.height, d.height) + 160;
  }
}
