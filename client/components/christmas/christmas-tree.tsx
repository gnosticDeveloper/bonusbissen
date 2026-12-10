import { cn } from "@/lib/helpers/utils";
import { bulbStyle } from "./christmas-lights";
import styles from "./christmas.module.css";

/**
 * Centers of the bulbs painted in `/tree.webp`, as percentages of the image box. That file is
 * `/tree.png` cropped to the tree (left 248, top 142, 758 × 976), so the trunk sits on the box's bottom edge.
 */
const BULBS: readonly (readonly [number, number])[] = [
  [61.2, 18.4],
  [37.9, 25.2],
  [48.8, 34.7],
  [69.1, 37.4],
  [30.7, 42.9],
  [47.1, 50],
  [74.8, 54.1],
  [26, 59.2],
  [44.9, 68.2],
  [72.2, 70.8],
  [19, 74.9],
  [85.1, 78.5],
  [47.5, 83.3],
];

/** Five-pointed star centered on (cx, cy). */
function starPath(cx: number, cy: number, outer: number, inner: number) {
  const points = Array.from({ length: 10 }, (_, index) => {
    const radius = index % 2 ? inner : outer;
    const angle = -Math.PI / 2 + (index * Math.PI) / 5;
    return `${(cx + radius * Math.cos(angle)).toFixed(2)} ${(cy + radius * Math.sin(angle)).toFixed(2)}`;
  });
  return `M ${points.join(" L ")} Z`;
}

const STAR = starPath(20, 20, 13, 5.5);

/**
 * Seasonal (Christmas): the brand-colored tree, its painted lights twinkling and a glowing star on its tip.
 * Size it with a width class (it is 0.78 times as wide as it is tall); the trunk rests on the bottom edge.
 */
export function ChristmasTree({ className }: { className?: string }) {
  return (
    <div aria-hidden="true" className={cn("relative", styles.tree, className)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/tree.webp" alt="" width={760} height={979} draggable={false} decoding="async" className="block h-auto w-full select-none" />
      {BULBS.map(([x, y], index) => (
        <span key={index} className={styles.treeGlow} style={{ left: `${x}%`, top: `${y}%`, ...bulbStyle(index) }} />
      ))}
      <span className={styles.starHalo} />
      <svg viewBox="0 0 40 40" className={styles.star}>
        <path d={STAR} fill="#f6b45a" stroke="#fde9c6" strokeWidth="1.2" strokeLinejoin="round" className={styles.starShape} />
      </svg>
    </div>
  );
}
