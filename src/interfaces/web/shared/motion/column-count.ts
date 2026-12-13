import type { RefObject } from "preact";
import { useEffect, useState } from "preact/hooks";

/**
 * How many columns a grid sits in now. A grid whose columns follow its width changes this while the sidebar slides or
 * the window is resized; a part that glides when it changes takes the count in its change key, so the move is one glide
 * and not a jump. `root` is watched for its size; `grid` (a selector inside it, or none for the root itself) is the
 * element whose tracks are counted. Zero until measured, and in a browser without ResizeObserver.
 */
export function useColumnCount(root: RefObject<HTMLElement | null>, grid: string | null = null): number {
  const [columns, setColumns] = useState(0);
  useEffect(() => {
    const node = root.current;
    if (node === null || typeof ResizeObserver === "undefined") return;
    const measure = (): void => {
      const list = grid === null ? node : node.querySelector(grid);
      if (list === null) return;
      setColumns(getComputedStyle(list).gridTemplateColumns.split(" ").length);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    measure();
    return () => {
      observer.disconnect();
    };
  }, [root, grid]);
  return columns;
}
