import type { JSX } from "preact";
import { useRef } from "preact/hooks";
import { useGlide } from "../motion/use-glide";

/** Share of the crosshair's height over which each end fades out. */
const FADE_STOP = 0.14;

/**
 * The inspection crosshair: a hairline at the observation being read that fades out at both ends. It is always drawn
 * at the observation's exact x; moving to another observation glides the drawing across, presentation only.
 */
export function ChartCrosshair(props: {
  readonly id: string;
  readonly x: number;
  readonly top: number;
  readonly bottom: number;
}): JSX.Element {
  const group = useRef<SVGGElement>(null);
  useGlide(group, () => ({ x: props.x, y: 0 }));
  const fade = `${props.id}-crosshair-fade`;
  return (
    <g ref={group} class="chart-crosshair" aria-hidden="true">
      <defs>
        <linearGradient id={fade} gradientUnits="userSpaceOnUse" x1={0} x2={0} y1={props.top} y2={props.bottom}>
          <stop class="chart-crosshair-stop" offset={0} stop-opacity={0} />
          <stop class="chart-crosshair-stop" offset={FADE_STOP} stop-opacity={1} />
          <stop class="chart-crosshair-stop" offset={1 - FADE_STOP} stop-opacity={1} />
          <stop class="chart-crosshair-stop" offset={1} stop-opacity={0} />
        </linearGradient>
      </defs>
      <line
        class="chart-guide"
        x1={props.x}
        x2={props.x}
        y1={props.top}
        y2={props.bottom}
        style={{ stroke: `url(#${fade})` }}
      />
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
      <circle class="chart-inspection-halo" cx={props.point.x} cy={props.point.y} r={8} />
      <circle class="chart-inspection-dot" cx={props.point.x} cy={props.point.y} r={4.5} />
    </g>
  );
}
