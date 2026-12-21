// Runs inside the page: draws an SVG as the browser shows it and returns it as a PNG data URL. `scale` is clamped so no
// side passes Chrome's canvas limit. It must stay one self-contained function: the driver serialises it into the page.
export async function renderSvg(svg: string, width: number, height: number, scale: number): Promise<string> {
  const image = new Image();
  await new Promise<void>((resolve, reject) => {
    image.onload = () => {
      resolve();
    };
    image.onerror = () => {
      reject(new Error("The picture would not load."));
    };
    image.src = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  });
  const factor = Math.min(scale, 16_000 / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * factor);
  canvas.height = Math.round(height * factor);
  canvas.getContext("2d")?.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/png");
}
