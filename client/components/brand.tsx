import { cn } from "@/lib/helpers/utils";

export function BrandMark({ size = "md", className }: { size?: "sm" | "md" | "lg"; className?: string }) {
  const box = size === "lg" ? "size-12" : size === "sm" ? "size-8" : "size-10";
  return <img src="/bonusbissen-logo.webp" alt="" className={cn("object-contain", box, className)} aria-hidden="true" />;
}

type BrandLockupProps = {
  size?: "sm" | "md" | "lg";
  subtitle?: string;
  color?: string;
  /** Decoration drawn over the mark (e.g. a seasonal hat), positioned against the mark's box. */
  markAccessory?: React.ReactNode;
};

export function BrandLockup({ size = "md", subtitle, color, markAccessory }: BrandLockupProps) {
  return (
    <div className="flex items-center gap-2.5" style={{ "--brand-lockup-accent": color || "var(--primary)" } as React.CSSProperties}>
      {markAccessory ? (
        <span className="relative shrink-0">
          <BrandMark size={size} className="block" />
          {markAccessory}
        </span>
      ) : (
        <BrandMark size={size} />
      )}
      <div className="flex flex-col leading-tight">
        <span className={cn("font-bold tracking-tight text-foreground", size === "lg" ? "text-xl" : "text-base")}>Bonus Bissen</span>
        {subtitle ? <span className="text-xs text-foreground/80">{subtitle}</span> : null}
      </div>
    </div>
  );
}
