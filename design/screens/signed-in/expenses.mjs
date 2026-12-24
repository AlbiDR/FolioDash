// The Expenses page with a spreadsheet connected (expenses-view.tsx): the page itself, without the sample notice.
// Mock values: the same days as the sample tracker, one of them typed and not saved yet.
import { text, instance } from "../../file/lib.mjs";
import { C } from "../../parts/components.mjs";
import * as E from "../expenses.mjs";
import { TYPED } from "../states/expense-states.mjs";
import * as P from "./parts.mjs";
import { fix } from "../wrong-kit.mjs";

// Beside a taller card the shorter one takes its height; the deep card puts the spare height above the figure.
const level = (card, top) => { fix(card, null, { sizingV: "fill" }); if (top) fix(card, { name: top, type: "FRAME" }, { sizingV: "fill" }); };
const sized = (phone, w) => (phone ? {} : { sizingH: "fixed", w });
const page = (o) => (body, phone) => {
  P.para(body, E.INTRO);
  const pair = (name) => (phone ? body : P.columns(body, name));
  const day = pair("Hero");
  E.entry(day, phone ? 358 : 729, phone, sized(phone, 729), o);
  const week = E.week(day, phone ? 358 : 400, phone, sized(phone, 400));
  if (!phone) level(week);
  const tabs = phone ? body : E.centered(body, "Tabs");
  instance(tabs, C["Expense tabs"], {}, phone ? P.full : {});
  text(body, "Year 2026", "lead/semibold", "color/text", { name: "Heading" });
  const year = pair("Trends");
  const total = instance(year, C["Total card"], { Layout: phone ? "Phone" : "Desktop" }, phone ? P.full : { width: 360 });
  if (!phone) level(total, "Stratum 0");
  E.averages(year, phone ? 358 : 769, phone, sized(phone, 769));
  E.record(body, phone ? 358 : 1153, phone);
};

export const states = [{ page: "Expenses", title: "A day being typed", draw: page(TYPED) }];
