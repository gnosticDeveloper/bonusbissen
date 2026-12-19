"use client";

import { useId, type ReactNode } from "react";
import { Ban, Check, CircleHelp } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/helpers/utils";

/** 44px-tall buttons for this page (the shared primitive's sizes stop at 36px). */
export const menuButton = {
  primary: buttonVariants({ variant: "default", className: "h-11 gap-2 px-4 text-[15px] font-semibold hover:brightness-110" }),
  outline: buttonVariants({ variant: "outline", className: "h-11 gap-2 px-4 text-[15px] font-semibold" }),
  ghost: buttonVariants({ variant: "ghost", className: "h-11 gap-2 px-3 text-[15px] font-semibold" }),
  danger: buttonVariants({
    variant: "outline",
    className:
      "h-11 gap-2 border-red-500/40 px-4 text-[15px] font-semibold text-red-700 hover:bg-red-500/10 dark:text-red-300 focus-visible:border-red-500",
  }),
  dangerSolid: buttonVariants({
    variant: "default",
    className: "h-11 gap-2 bg-red-600 px-4 text-[15px] font-semibold text-white hover:bg-red-700",
  }),
  icon: buttonVariants({ variant: "outline", className: "size-11 p-0" }),
} as const;

/**
 * A "?" with help text that shows on hover and on keyboard focus. Rendered in place (no portal),
 * so it also works inside a modal `<dialog>`, which sits in the top layer above anything portaled.
 * The 44px button is the touch target; the drawn circle is smaller.
 */
export function HelpTip({
  label,
  children,
  align = "start",
  side = "bottom",
  className,
  guide,
}: {
  label: string;
  children: ReactNode;
  align?: "start" | "end";
  /** `top` for tips near the bottom of a scrolling area, where a tooltip below would be cut off. */
  side?: "top" | "bottom";
  className?: string;
  /** `data-guide` target name, for the dashboard guides. */
  guide?: string;
}) {
  const id = useId();
  return (
    <span className={cn("group/help relative inline-flex", className)} data-guide={guide}>
      <button
        type="button"
        aria-label={label}
        aria-describedby={id}
        className="grid size-11 place-items-center rounded-full text-foreground/60 transition-colors hover:text-foreground focus-visible:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-primary motion-reduce:transition-none"
      >
        <CircleHelp className="size-5" aria-hidden="true" />
      </button>
      <span
        id={id}
        role="tooltip"
        className={cn(
          side === "bottom" ? "top-[calc(100%-2px)]" : "bottom-[calc(100%-2px)]",
          "pointer-events-none invisible absolute z-30 w-64 rounded-lg bg-foreground px-3 py-2.5 text-left text-sm font-medium leading-snug text-background opacity-0 shadow-lg transition-opacity duration-150 motion-reduce:transition-none",
          "group-hover/help:visible group-hover/help:opacity-100 group-focus-within/help:visible group-focus-within/help:opacity-100",
          align === "start" ? "-left-2" : "-right-2",
        )}
      >
        {children}
      </span>
    </span>
  );
}

/** Availability as icon + words, never color alone. */
export function AvailabilityLabel({ available }: { available: boolean }) {
  return available ? (
    <>
      <Check className="size-4" aria-hidden="true" strokeWidth={2.5} />
      Disponible
    </>
  ) : (
    <>
      <Ban className="size-4" aria-hidden="true" />
      No disponible
    </>
  );
}

export const availabilityClass = (available: boolean) =>
  available
    ? "border-primary/70 bg-primary/10 text-foreground"
    : "border-dashed border-foreground/40 bg-transparent text-foreground/70";

/** Small count/label chip. */
export function Chip({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex shrink-0 items-center whitespace-nowrap rounded-md border border-border px-2 py-0.5 text-[13px] text-foreground/75", className)}>
      {children}
    </span>
  );
}

export function InlineError({ id, message }: { id?: string; message?: string | null }) {
  if (!message) return null;
  return (
    <p id={id} className="mt-1.5 text-sm font-medium text-red-700 dark:text-red-300">
      {message}
    </p>
  );
}

/** A failed request, inside a form: announced, and in the interface's voice. */
export function FormAlert({ message }: { message?: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2.5 text-sm leading-relaxed text-foreground">
      {message}
    </p>
  );
}

export const fieldClass =
  "h-11 w-full rounded-lg border border-foreground/25 bg-background px-3 text-base text-foreground transition-colors placeholder:text-foreground/50 hover:border-foreground/40 focus-visible:border-primary focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary aria-invalid:border-red-500 disabled:opacity-60 motion-reduce:transition-none";
