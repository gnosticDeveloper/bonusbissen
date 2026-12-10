"use client";

import { useRef, useState, type ReactNode } from "react";
import { Trash2 } from "lucide-react";
import type { ActionResult } from "@/lib/api";
import { Spinner } from "@/components/spinner";
import { MenuDialog } from "./menu-dialog";
import { FormAlert, menuButton } from "./menu-ui";

export type DeleteRequest = {
  title: string;
  /** What will be lost, with real counts. */
  message: ReactNode;
  /** Items without options get a lighter confirmation: no "can't undo" warning block. */
  light?: boolean;
  confirmLabel: string;
  action: () => Promise<ActionResult<void>>;
  onDeleted: () => void;
};

export function DeleteDialog({ request, onClose }: { request: DeleteRequest | null; onClose: () => void }) {
  const inFlight = useRef(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shown, setShown] = useState(request);

  // Keep the last request on screen while the dialog closes; reset the error for a new one.
  if (request && request !== shown) {
    setShown(request);
    setError(null);
  }

  async function confirm() {
    if (!request || inFlight.current) return;
    inFlight.current = true;
    setDeleting(true);
    setError(null);
    try {
      const result = await request.action();
      if (result.ok) request.onDeleted();
      else setError(result.error);
    } catch {
      setError("No pudimos eliminarlo. Revisá tu conexión y volvé a intentar.");
    } finally {
      inFlight.current = false;
      setDeleting(false);
    }
  }

  return (
    <MenuDialog
      open={Boolean(request)}
      onClose={onClose}
      busy={deleting}
      size="sm"
      title={shown?.title ?? ""}
      footer={
        <div className="flex justify-end gap-2.5">
          <button type="button" className={menuButton.outline} onClick={onClose} disabled={deleting} autoFocus>
            Cancelar
          </button>
          <button type="button" className={menuButton.dangerSolid} onClick={() => void confirm()} disabled={deleting}>
            {deleting ? <Spinner /> : <Trash2 className="size-4" aria-hidden="true" />}
            {deleting ? "Eliminando…" : shown?.confirmLabel}
          </button>
        </div>
      }
    >
      <div className="grid gap-3 text-[15px] leading-relaxed">
        <p>{shown?.message}</p>
        {!shown?.light && <p className="font-semibold">Esta acción no se puede deshacer.</p>}
        <FormAlert message={error} />
      </div>
    </MenuDialog>
  );
}
