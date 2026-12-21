// Runs inside the page: draws an SVG and a PNG of the same page onto two canvases, counts the pixels that differ and
// returns a map of where they are. The SVG is drawn the way an editor or a browser shows it, as an image, so fonts must
// be inside the file. It must stay one self-contained function: the driver serialises it into the page.

export interface PictureComparison {
  readonly width: number;
  readonly height: number;
  /** Share of pixels that differ by more than the threshold even after allowing the other picture to be a pixel off. */
  readonly differing: number;
  /** The same count without that allowance, so a whole-picture shift of one pixel still shows. */
  readonly strictDiffering: number;
  /** Mean of the largest channel difference over all pixels, 0 to 255. */
  readonly meanDifference: number;
  /** The share of differing pixels in each band of `band` rows, top to bottom, to say where the page diverges. */
  readonly bands: readonly number[];
  readonly band: number;
  /** The tiles of the picture with the most differing pixels, worst first, as device-pixel positions. */
  readonly hotspots: readonly { readonly x: number; readonly y: number; readonly share: number }[];
  /** Reference picture dimmed, with every differing pixel in red, as a PNG data URL. */
  readonly map: string;
  /** The SVG as the browser drew it, as a PNG data URL. */
  readonly drawn: string;
}

export async function comparePictures(svg: string, png: string, threshold: number): Promise<PictureComparison> {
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
  const reference = await load(`data:image/png;base64,${png}`);
  const drawn = await load(URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" })));
  const width = reference.naturalWidth;
  const height = reference.naturalHeight;
  const canvasOf = (image: HTMLImageElement): HTMLCanvasElement => {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    canvas.getContext("2d", { willReadFrequently: true })?.drawImage(image, 0, 0, width, height);
    return canvas;
  };
  const left = canvasOf(reference);
  const right = canvasOf(drawn);
  const a = left.getContext("2d")?.getImageData(0, 0, width, height).data;
  const b = right.getContext("2d")?.getImageData(0, 0, width, height).data;
  if (a === undefined || b === undefined) throw new Error("A canvas could not be read.");
  const band = 400;
  const counts = new Array<number>(Math.ceil(height / band)).fill(0);
  const tile = 80;
  const tilesAcross = Math.ceil(width / tile);
  const tiles = new Map<number, number>();
  const map = new Uint8ClampedArray(a.length);
  let differing = 0;
  let strict = 0;
  let sum = 0;
  const gap = (from: Uint8ClampedArray, to: Uint8ClampedArray, index: number, other: number): number =>
    Math.max(
      Math.abs((from[index] ?? 0) - (to[other] ?? 0)),
      Math.abs((from[index + 1] ?? 0) - (to[other + 1] ?? 0)),
      Math.abs((from[index + 2] ?? 0) - (to[other + 2] ?? 0)),
    );
  /** The smallest gap between a pixel and the pixels around its twin: a glyph edge half a pixel off is not a difference. */
  const nearest = (from: Uint8ClampedArray, to: Uint8ClampedArray, index: number): number => {
    const x = (index / 4) % width;
    const y = Math.floor(index / 4 / width);
    let best = 255;
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        if (x + dx < 0 || x + dx >= width || y + dy < 0 || y + dy >= height) continue;
        best = Math.min(best, gap(from, to, index, ((y + dy) * width + x + dx) * 4));
      }
    return best;
  };
  for (let index = 0; index < a.length; index += 4) {
    const delta = Math.max(
      Math.abs((a[index] ?? 0) - (b[index] ?? 0)),
      Math.abs((a[index + 1] ?? 0) - (b[index + 1] ?? 0)),
      Math.abs((a[index + 2] ?? 0) - (b[index + 2] ?? 0)),
    );
    sum += delta;
    if (delta > threshold) strict++;
    if (delta > threshold && Math.max(nearest(a, b, index), nearest(b, a, index)) > threshold) {
      differing++;
      const row = Math.floor(index / 4 / width);
      counts[Math.floor(row / band)] = (counts[Math.floor(row / band)] ?? 0) + 1;
      const key = Math.floor(row / tile) * tilesAcross + Math.floor((index / 4 - row * width) / tile);
      tiles.set(key, (tiles.get(key) ?? 0) + 1);
      map[index] = 255;
      map[index + 1] = 0;
      map[index + 2] = 60;
      map[index + 3] = 255;
    } else {
      map[index] = (a[index] ?? 0) * 0.35 + 90;
      map[index + 1] = (a[index + 1] ?? 0) * 0.35 + 90;
      map[index + 2] = (a[index + 2] ?? 0) * 0.35 + 90;
      map[index + 3] = 255;
    }
  }
  const mapCanvas = document.createElement("canvas");
  mapCanvas.width = width;
  mapCanvas.height = height;
  mapCanvas.getContext("2d")?.putImageData(new ImageData(map, width, height), 0, 0);
  return {
    width,
    height,
    differing: differing / (width * height),
    strictDiffering: strict / (width * height),
    meanDifference: sum / (width * height),
    bands: counts.map((count) => count / (width * band)),
    band,
    hotspots: [...tiles.entries()]
      .sort((first, second) => second[1] - first[1])
      .slice(0, 12)
      .map(([key, count]) => ({
        x: (key % tilesAcross) * tile,
        y: Math.floor(key / tilesAcross) * tile,
        share: count / (tile * tile),
      })),
    map: mapCanvas.toDataURL("image/png"),
    drawn: right.toDataURL("image/png"),
  };
}
