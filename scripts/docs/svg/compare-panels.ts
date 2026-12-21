// Runs inside the page: draws a combined SVG and checks each panel of it against the screenshot of the page it came
// from, so a file that puts the pages side by side is proved and not only each page on its own. Returns, for each panel,
// the share of its pixels that differ by more than `threshold`. It must stay one self-contained function: the driver
// serialises it into the page.
export async function comparePanels(
  svg: string,
  boxes: readonly { x: number; y: number; width: number; height: number }[],
  pngs: readonly string[],
  /** Where to look inside each panel (a popup is judged on its own panel, the page behind it is not drawn), or null for all of it. */
  regions: readonly ({ x: number; y: number; width: number; height: number } | null)[],
  threshold: number,
): Promise<number[]> {
  const load = (source: string): Promise<HTMLImageElement> =>
    new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => {
        resolve(image);
      };
      image.onerror = () => {
        reject(new Error("A picture would not load."));
      };
      image.src = source;
    });
  const drawn = await load(URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" })));
  const shares: number[] = [];
  for (const [index, box] of boxes.entries()) {
    const reference = await load(`data:image/png;base64,${pngs[index] ?? ""}`);
    const width = reference.naturalWidth;
    const height = reference.naturalHeight;
    const read = (draw: (context: CanvasRenderingContext2D) => void): Uint8ClampedArray => {
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext("2d", { willReadFrequently: true });
      if (context === null) throw new Error("A canvas could not be read.");
      draw(context);
      return context.getImageData(0, 0, width, height).data;
    };
    const a = read((context) => {
      context.drawImage(reference, 0, 0, width, height);
    });
    const b = read((context) => {
      context.drawImage(drawn, box.x, box.y, box.width, box.height, 0, 0, width, height);
    });
    let differing = 0;
    let counted = 0;
    const region = regions[index] ?? null;
    const scale = width / box.width;
    const from = region === null ? 0 : Math.max(0, Math.floor(region.x * scale));
    const to = region === null ? width : Math.min(width, Math.ceil((region.x + region.width) * scale));
    const top = region === null ? 0 : Math.max(0, Math.floor(region.y * scale));
    const bottom = region === null ? height : Math.min(height, Math.ceil((region.y + region.height) * scale));
    for (let at = 0; at < a.length; at += 4) {
      const column = (at / 4) % width;
      const line = Math.floor(at / 4 / width);
      if (column < from || column >= to || line < top || line >= bottom) continue;
      counted += 1;
      const largest = Math.max(
        Math.abs((a[at] ?? 0) - (b[at] ?? 0)),
        Math.abs((a[at + 1] ?? 0) - (b[at + 1] ?? 0)),
        Math.abs((a[at + 2] ?? 0) - (b[at + 2] ?? 0)),
      );
      if (largest > threshold) differing += 1;
    }
    shares.push(counted === 0 ? 1 : differing / counted);
  }
  return shares;
}
