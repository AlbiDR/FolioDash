// The offer of market prices on the Portfolio (app/portfolio/price-offer.tsx, features/account/prices/prices-panel.tsx), word for word.
import { add, frame, instance, ref, run } from "../../file/lib.mjs";
import { C } from "../../parts/components.mjs";
import { fixes } from "../sections.mjs";
import { adding, working } from "../signed-in/market-prices.mjs";
import { button, card, heading, message } from "../wrong-kit.mjs";

/** The panel the offer opens. */
function panel(c, p, draw) {
  const s = card(c, p, "Market prices");
  heading(s, "Market prices");
  draw(s);
}

/** The offer: its two answers stand beside the words on a wide screen, and share one row under them on a phone. */
function offer(c, p) {
  const m = message(c, p, "Info", {
    title: "See every day in between",
    body: "Real published prices can fill the estimated days, for free. You can also do this later, in Your data.",
  });
  const answers = frame(p, { name: "Answers", layout: "h", gap: "space/2", sizingH: c.phone ? "fill" : "hug" });
  instance(
    answers,
    C.Button,
    { Kind: "Accent", Interaction: "Rest", Label: "Add real prices" },
    c.phone ? { sizingH: "fill" } : { sizingH: "fixed", width: 145 },
  );
  instance(answers, C.Link, { Kind: "Action", Label: "No thanks" });
  if (c.phone) {
    fixes.push({ of: m, find: { name: "More" }, set: { visible: true } });
    add("node.reparent", {
      ids: [ref(answers)],
      parent: { $ref: run("node.find", { root: ref(m), name: "More" }), field: "ids/0" },
    });
  } else {
    add("component.detach", { ids: [ref(m)] }); // the part keeps its answers under its words; here they stand beside them
    add("node.reparent", { ids: [ref(answers)], parent: ref(m) });
    add("node.set", { ids: [ref(answers)], sizingV: "fill" }); // centered beside the words, while the icon stays at their first line
  }
}

export const priceOffer = [
  [
    [
      "Under the Performance chart, for a person who never had market prices: asked once, and a no is final",
      (p, c) => offer(c, p),
    ],
    [
      "Add real prices opens the steps over the chart",
      (p, c) => panel(c, p, (s) => adding(s, c.phone, { brief: true })),
    ],
  ],
  [
    [
      "The prices are there: the way back to the chart",
      (p, c) =>
        panel(c, p, (s) => {
          working(s, c.phone);
          button(c, s, "See them on your chart", { kind: "Accent" });
        }),
    ],
  ],
];
