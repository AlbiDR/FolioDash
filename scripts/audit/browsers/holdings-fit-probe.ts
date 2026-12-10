// Holdings fits its card, read inside the page in any engine (cross-engine.ts): nothing overflows sideways, the share bar and
// each fund's container stay inside the card, and no fund name breaks inside a word. Returns "ok" or what is wrong.
export const HOLDINGS_FIT = `(() => {
      const card = document.querySelector(".portfolio-holdings");
      if (!card) return "missing";
      const box = card.getBoundingClientRect();
      if (card.scrollWidth > card.clientWidth + 1) return "the card overflows sideways";
      const bar = card.querySelector(".holdings-share");
      if (!bar) return "no share bar";
      const strip = bar.getBoundingClientRect();
      if (strip.left < box.left - 1 || strip.right > box.right + 1) return "the share bar leaves the card";
      const phone = getComputedStyle(card.querySelector(".mobile-holdings")).display !== "none";
      if (!phone) return "ok";
      const outside = [...card.querySelectorAll(".mobile-holdings > li")].filter((item) => {
        const place = item.getBoundingClientRect();
        return place.left < box.left - 1 || place.right > box.right + 1;
      }).length;
      if (outside > 0) return "a fund container leaves the card";
      // A word wider than its box is split mid-word: measure each word in the name's own font.
      const context = document.createElement("canvas").getContext("2d");
      const cut = [...card.querySelectorAll(".holding-name")].filter((n) => {
        context.font = getComputedStyle(n).font;
        const widest = Math.max(...n.textContent.split(/\\s+/u).map((word) => context.measureText(word).width));
        return n.scrollWidth > n.clientWidth + 1 || n.clientWidth < widest - 1;
      }).length;
      return cut > 0 ? "a fund name is cut off" : "ok";
    })()`;
