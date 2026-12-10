"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/helpers/utils";

type MenuDialogProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  /** Short line under the title; also the dialog's accessible description. */
  description?: string;
  /** While true, Escape, the backdrop and the close button do nothing (a save is in flight). */
  busy?: boolean;
  size?: "sm" | "md" | "lg";
  footer?: ReactNode;
  children?: ReactNode;
  /** Classes for the body wrapper (the item dialog lays out its own columns). */
  bodyClassName?: string;
};

const SIZES = { sm: "max-w-md", md: "max-w-lg", lg: "max-w-5xl" } as const;

/**
 * The menu page's modal, over the native `<dialog>` like the profile page's confirmation:
 * `showModal()` gives the top layer, makes the rest of the page inert (so focus stays inside)
 * and closes on Escape. Focus returns to the element that opened it.
 */
export function MenuDialog({ open, onClose, title, description, busy = false, size = "md", footer, children, bodyClassName }: MenuDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const pointerDownOnBackdrop = useRef(false);
  const returnFocus = useRef<HTMLElement | null>(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      returnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
      // The opener may be gone (e.g. a deleted row): only refocus it while it's still in the page.
      const target = returnFocus.current;
      if (target?.isConnected) target.focus();
    };
  }, [open]);

  function requestClose() {
    if (!busy) onClose();
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      onCancel={(event) => {
        event.preventDefault();
        requestClose();
      }}
      onClose={() => {
        // The browser can force-close it (a repeated Escape); keep the parent's state in sync.
        if (open) onClose();
      }}
      onPointerDown={(event) => {
        pointerDownOnBackdrop.current = event.target === event.currentTarget;
      }}
      onClick={(event) => {
        // The dialog has no padding, so a click on the dialog element itself landed on the backdrop.
        if (pointerDownOnBackdrop.current && event.target === event.currentTarget) requestClose();
        pointerDownOnBackdrop.current = false;
      }}
      className={cn(
        "m-auto max-h-[min(92dvh,56rem)] w-[calc(100%-2rem)] flex-col overflow-hidden rounded-2xl border border-border bg-card p-0 text-foreground shadow-2xl backdrop:bg-black/70 backdrop:backdrop-blur-[2px] open:flex",
        SIZES[size],
      )}
    >
      {open && (
        <>
          <header className="flex shrink-0 items-start justify-between gap-4 border-b border-border px-5 py-3.5">
            <div className="min-w-0 py-1.5">
              <h2 id={titleId} className="text-xl font-bold leading-tight text-balance">
                {title}
              </h2>
              {description && (
                <p id={descriptionId} className="mt-1 text-sm leading-relaxed text-foreground/75">
                  {description}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={requestClose}
              disabled={busy}
              aria-label="Cerrar"
              className="grid size-11 shrink-0 place-items-center rounded-lg border border-border text-foreground/80 transition-colors hover:bg-foreground/10 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-50 motion-reduce:transition-none"
            >
              <X className="size-5" aria-hidden="true" />
            </button>
          </header>
          <div className={cn("min-h-0 flex-1 overflow-y-auto px-5 py-4", bodyClassName)}>{children}</div>
          {footer && <footer className="shrink-0 border-t border-border px-5 py-3">{footer}</footer>}
        </>
      )}
    </dialog>
  );
}
