// Checkpoints with a spreadsheet connected (checkpoints-view.tsx): the same form and list as the sample, working. Dates and figures are mock.
import { frame } from "../../file/lib.mjs";
import { form, list } from "../checkpoints.mjs";

function connected(body, phone) {
  const cols = frame(body, { name: "Columns", layout: phone ? "v" : "h", gap: phone ? "space/3" : "space/4", cross: "min" });
  form(cols, phone, { signedIn: true, day: "22/12/2026" });
  list(cols, phone, { signedIn: true });
}
export const states = [{ page: "Checkpoints", title: "Connected", draw: connected }];
