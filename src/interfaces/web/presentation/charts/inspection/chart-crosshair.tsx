import type { JSX } from "preact";
import { useRef } from "preact/hooks";
import { useGlide } from "../motion/use-glide";
import { HALO_RADIUS, LATEST_RADIUS } from "../plot/chart-marks";

/**
 * The inspection crosshair: a hairline at the observation being read, from the plot's top to its baseline. It is always
 * drawn at the observation's exact x; moving to another observation glides the drawing across, presentation only.
 */
export function ChartCrosshair(props: {
  readonly x: number;
  readonly top: number;
  readonly bottom: number;
}): JSX.Element {
  const group = useRef<SVGGElement>(null);
  useGlide(group, () => ({ x: props.x, y: 0 }));
  return (
    <g ref={group} class="chart-crosshair" aria-hidden="true">
      <line class="chart-guide" x1={props.x} x2={props.x} y1={props.top} y2={props.bottom} />
    </g>
  );
}

/** One series' dot and halo on the observation being read. Moves to the next observation by gliding, never by being redrawn elsewhere. */
export function InspectionDot(props: {
  readonly className: string;
  readonly style?: Readonly<Record<string, string>>;
  readonly highlighted: boolean;
  readonly point: { readonly x: number; readonly y: number } | undefined;
}): JSX.Element | null {
  const group = useRef<SVGGElement>(null);
  useGlide(group, () => (props.point === undefined ? null : { x: props.point.x, y: props.point.y }));
  if (props.point === undefined) return null;
  return (
    <g ref={group} class={props.className} style={props.style} data-highlighted={props.highlighted}>
      <circle class="chart-inspection-halo" cx={props.point.x} cy={props.point.y} r={HALO_RADIUS} />
      <circle class="chart-inspection-dot" cx={props.point.x} cy={props.point.y} r={LATEST_RADIUS} />
    </g>
  );
}
