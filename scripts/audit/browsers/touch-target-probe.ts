// The controls on a phone that are hard to hit, read inside the page in any engine (cross-engine.ts). What a finger hits
// is the control's box, or the hit box laid over it where it has one: an absolutely placed ::after, as on the section
// bar's 32px chips, whose hit box fills the bar's 48px row (docs/operations/web-quality.md, Section bar). A control is
// hard to hit when that height is under 40px. A control hidden from everyone with aria-hidden (the reset icon at rest, drawn
// small and unreachable) is not one a finger can reach, so it is not read. Returns up to four, each named by tag, first class, text and height.
export const SMALL_TOUCH_TARGETS = `(() => {
  const hitHeight = (el) => {
    const height = el.getBoundingClientRect().height;
    const after = getComputedStyle(el, "::after");
    if (after.position !== "absolute" || after.content === "none" || after.content === "normal") return height;
    return Math.max(height, height - parseFloat(after.top) - parseFloat(after.bottom));
  };
  return [...document.querySelectorAll("button, a[href], summary")].filter((el) => {
    const box = el.getBoundingClientRect();
    return box.width > 0 && box.height > 0 && getComputedStyle(el).visibility !== "hidden" && !el.closest("[inert]") && el.getAttribute("aria-hidden") !== "true" && hitHeight(el) < 40 && !(el instanceof SVGElement) && getComputedStyle(el).display !== "inline" && !el.classList.contains("stretched") && !el.classList.contains("visually-hidden");
  }).slice(0, 4).map((el) => el.tagName.toLowerCase() + "." + String(el.className).split(" ")[0] + " " + el.textContent.trim().slice(0, 20) + " " + Math.round(hitHeight(el)));
})()`;
