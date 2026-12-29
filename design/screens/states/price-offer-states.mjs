// The offer of market prices on the Portfolio (app/portfolio/price-offer.tsx, features/account/prices/prices-panel.tsx), word for word.
import { add, instance, ref, run } from "../../file/lib.mjs";
import { C } from "../../parts/components.mjs";
import { adding, working } from "../signed-in/market-prices.mjs";
import { button, card, heading, message } from "../wrong-kit.mjs";

/** The panel the offer opens. */
function panel(c, p, draw) {
  const s = card(c, p, "Market prices");
  heading(s, "Market prices");
  draw(s);
}

/** The offer: its yes is a button, its no only words. */
function offer(c, p) {
  const m = message(c, p, "Info", {
    title: "See every day in between",
    body: "The days between your statements are estimated. Real published prices can fill them, for free. You can also do this later, in Your data.",
    actions: [["Add real prices", { kind: "Accent" }]],
  });
  const no = instance(p, C.Link, { Kind: "Action", Label: "No thanks" });
  add("node.reparent", { ids: [ref(no)], parent: { $ref: run("node.find", { root: ref(m), name: "More" }), field: "ids/0" } });
}

export const priceOffer = [
  [["Under the Performance chart, for a person who never had market prices: asked once, and a no is final", (p, c) => offer(c, p)], ["Add real prices opens the steps over the chart", (p, c) => panel(c, p, (s) => adding(s, c.phone, { brief: true }))]],
  [["The prices are there: the way back to the chart", (p, c) => panel(c, p, (s) => {
    working(s, c.phone);
    button(c, s, "See them on your chart", { kind: "Accent" });
  })]],
];
