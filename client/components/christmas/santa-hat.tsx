import { cn } from "@/lib/helpers/utils";

/**
 * Seasonal (Christmas): the Santa hat that sits on the brand mark. Pass it to `BrandLockup`'s
 * `markAccessory`; it is positioned against the mark's box, so it scales with the `sm` mark (32px).
 */
export function SantaHat({ className }: { className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/gorro-de-navidad.webp"
      alt=""
      aria-hidden="true"
      draggable={false}
      className={cn("pointer-events-none absolute left-0.5 -top-2.75 w-7.5 max-w-none -rotate-14 select-none", className)}
    />
  );
}
