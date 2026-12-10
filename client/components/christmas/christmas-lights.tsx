import type { CSSProperties } from "react";
import { cn } from "@/lib/helpers/utils";
import styles from "./christmas.module.css";

/**
 * Brand colors, in the order they hang on the wire: the primary orange, the cream of the logo's letters
 * (foreground on dark themes) and a warm amber between the two. Theme variables, so they follow the tokens.
 */
const BULB_COLORS = ["var(--primary)", "var(--foreground)", "color-mix(in oklab, var(--primary) 50%, #ffe7b8)"] as const;
/** Each color twinkles at its own pace, so a string never blinks in unison. */
const BULB_DURATIONS = [2.1, 2.7, 3.3] as const;

/** Wire scallop in viewBox units: each bulb hangs from the bottom of one. */
const SEGMENT = 40;
const DEPTH = 20;

/** Color and twinkle timing of the bulb at `index`, deterministic so server and client render the same markup. */
export function bulbStyle(index: number, offset = 0): CSSProperties {
  const color = (index + offset) % BULB_COLORS.length;
  return {
    "--bulb-color": BULB_COLORS[color],
    "--bulb-duration": `${BULB_DURATIONS[color]}s`,
    "--bulb-delay": `${-(((index + offset) * 0.37) % BULB_DURATIONS[color]).toFixed(2)}s`,
  } as CSSProperties;
}

function Bulb({ index, offset, style }: { index: number; offset: number; style: CSSProperties }) {
  return (
    <span className={styles.bulb} style={{ ...bulbStyle(index, offset), ...style }}>
      <span className={styles.socket} />
      <span className={styles.glass} />
    </span>
  );
}

type ChristmasLightsProps = {
  bulbs: number;
  /**
   * `top` drapes the string along a top edge. `left` / `right` run it down that side of an element, its
   * scallops and bulbs pointing away from the element. Size the box along the string (width for `top`,
   * height for the sides); the scallops stretch with it, so pass fewer `bulbs` for shorter boxes.
   */
  edge?: "top" | "left" | "right";
  /** Shifts the color sequence, so neighboring strings don't start on the same color. */
  offset?: number;
  className?: string;
};

/** Seasonal (Christmas): a draped string of twinkling lights. Purely decorative. */
export function ChristmasLights({ bulbs, edge = "top", offset = 0, className }: ChristmasLightsProps) {
  const length = bulbs * SEGMENT;
  const vertical = edge !== "top";
  // The wire is fixed along the element's edge (1) and sags away from it (DEPTH - 1).
  const fixed = edge === "left" ? DEPTH - 1 : 1;
  const sag = edge === "left" ? 1 : DEPTH - 1;

  const scallops = Array.from({ length: bulbs }, (_, index) => {
    const start = index * SEGMENT;
    // A quadratic with its control at the far edge bottoms out halfway, where the bulb hangs.
    return vertical ? `Q ${sag} ${start + SEGMENT / 2} ${fixed} ${start + SEGMENT}` : `Q ${start + SEGMENT / 2} ${sag} ${start + SEGMENT} ${fixed}`;
  }).join(" ");
  const path = vertical ? `M ${fixed} 0 ${scallops}` : `M 0 ${fixed} ${scallops}`;
  // A bulb hangs downward unrotated; on the sides it points outward.
  const rotate = edge === "left" ? "90deg" : edge === "right" ? "-90deg" : "0deg";

  return (
    <div aria-hidden="true" className={cn("relative", styles.lights, vertical ? styles.lightsSide : styles.lightsTop, className)}>
      <svg className={styles.wire} viewBox={vertical ? `0 0 ${DEPTH} ${length}` : `0 0 ${length} ${DEPTH}`} preserveAspectRatio="none">
        <path d={path} fill="none" stroke="#4a3b2e" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
      </svg>
      {Array.from({ length: bulbs }, (_, index) => {
        const along = `${((index + 0.5) / bulbs) * 100}%`;
        const position = vertical ? { top: along, left: "50%" } : { left: along, top: "50%" };
        return <Bulb key={index} index={index} offset={offset} style={{ ...position, rotate }} />;
      })}
    </div>
  );
}

/** Vertical gap between bulbs on a hanging strand, in px. */
const STRAND_SPACING = 26;
const socketTop = (index: number) => (index + 0.6) * STRAND_SPACING - 10;

type HangingLightsProps = {
  bulbs: number;
  /** Sways like a pendulum from its top. Pass different durations to neighbors so they drift apart. */
  sway?: boolean;
  swayDuration?: number;
  swayDelay?: number;
  /** Swing to each side, in degrees. */
  swayAngle?: number;
  offset?: number;
  /** Position the strand's top at the point it hangs from. */
  className?: string;
};

/** Seasonal (Christmas): a strand of lights dangling straight down from its top. Purely decorative. */
export function HangingLights({ bulbs, sway = false, swayDuration = 4, swayDelay = 0, swayAngle = 5, offset = 0, className }: HangingLightsProps) {
  const style = {
    height: bulbs * STRAND_SPACING + 8,
    "--sway-duration": `${swayDuration}s`,
    "--sway-delay": `${-swayDelay}s`,
    "--sway-angle": `${swayAngle}deg`,
  } as CSSProperties;

  return (
    <div aria-hidden="true" className={cn("relative", styles.strand, sway && styles.sway, className)} style={style}>
      {/* The wire ends at the last bulb's socket. */}
      <span className={styles.strandWire} style={{ height: socketTop(bulbs - 1) + 3 }} />
      {Array.from({ length: bulbs }, (_, index) => (
        // Bulbs tip alternately to each side, the way they hang on a real strand.
        <Bulb key={index} index={index} offset={offset} style={{ top: socketTop(index), left: "50%", rotate: index % 2 ? "-22deg" : "22deg" }} />
      ))}
    </div>
  );
}
