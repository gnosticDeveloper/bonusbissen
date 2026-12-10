import { cn } from "@/lib/helpers/utils";
import styles from "./christmas.module.css";

type GiftBoxProps = {
  /** Wrapping paper color. */
  box: string;
  /** Ribbon and bow color. */
  ribbon: string;
  className?: string;
};

/** Seasonal (Christmas): a wrapped present with a bow. Size it with a width class; it keeps its proportions. */
export function GiftBox({ box, ribbon, className }: GiftBoxProps) {
  return (
    <svg aria-hidden="true" viewBox="0 0 48 48" className={cn(styles.gift, className)}>
      {/* Box and lid */}
      <rect x="6" y="20" width="36" height="27" rx="2" fill={box} />
      <rect x="6" y="20" width="36" height="4" fill="#000" opacity="0.18" />
      <rect x="3" y="13" width="42" height="9" rx="2" fill={box} />
      <rect x="9" y="27" width="3" height="16" rx="1.5" fill="#fff" opacity="0.18" />
      {/* Ribbon */}
      <rect x="21" y="13" width="6" height="34" fill={ribbon} />
      <rect x="21" y="20" width="6" height="2" fill="#000" opacity="0.15" />
      {/* Bow */}
      <ellipse cx="16.5" cy="9" rx="7" ry="4.2" transform="rotate(-22 16.5 9)" fill="none" stroke={ribbon} strokeWidth="3" />
      <ellipse cx="31.5" cy="9" rx="7" ry="4.2" transform="rotate(22 31.5 9)" fill="none" stroke={ribbon} strokeWidth="3" />
      <circle cx="24" cy="12" r="3.2" fill={ribbon} />
    </svg>
  );
}
