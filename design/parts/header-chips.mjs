// The two chips the header can hold. They are made before the header, which draws them in their place.
import { frame, text, rect } from "../file/lib.mjs";
import { control, STATES } from "../system/states.mjs";
import { set, single, prop } from "./kit.mjs";

export function headerChips() {
  const chips = [];
  set("Status chip", STATES.filter((s) => s !== "Disabled").map((state) => {
    const f = control(null, "surface", state, { name: "Interaction=" + state, h: 36, sizingH: "hug", layout: "h", gap: "space/2", pad: ["space/0", "space/2-5"], radius: "shape/md" });
    rect(f, { name: "Dot", ellipse: true, w: 8, h: 8, fill: "color/warning" });
    chips.push(text(f, "Reconnect with Google", "small/regular", "color/muted", { name: "Label" }));
    return f;
  }), 4);
  prop("Label", chips);

  // On a phone the status is a line of words under the title, not a chip.
  const lines = [];
  set("Status line", STATES.filter((s) => s !== "Disabled").map((state) => {
    const f = control(null, "flat", state, { name: "Interaction=" + state, layout: "h", sizingH: "hug", h: 18, gap: "space/2", pad: ["space/0"], radius: "shape/sm" });
    rect(f, { name: "Dot", ellipse: true, w: 8, h: 8, fill: "color/warning" });
    lines.push(text(f, "Reconnect with Google", "caption/regular", "color/muted", { name: "Label" }));
    return f;
  }), 4);
  prop("Label", lines);

  const up = frame(null, { name: "Update chip", layout: "h", sizingH: "hug", h: 36, gap: "space/1", pad: ["space/0", "space/2"], radius: "shape/md", stroke: "edge/raised", fill: "color/surface" });
  text(up, "Updated to", "small/regular", "color/muted");
  const rev = text(up, "3bd393c", "small/semibold", "color/text", { name: "Revision", underline: true });
  single("Update chip", up); prop("Revision", [rev]);
}
