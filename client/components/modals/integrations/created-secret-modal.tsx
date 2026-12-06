"use client";

import { useModal } from "@/components/modal";
import { Button } from "@/components/ui/button";
import { Check, Copy } from "lucide-react";
import { useEffect, useRef, useState } from "react";

/**
 * Shows a freshly created secret once. The value lives only in this modal's props: it is not put in a
 * URL, storage or log, and it is gone when the modal closes. The clipboard is only written from the
 * button's click handler, and a refusal is said out loud instead of leaving the user guessing.
 */
export default function CreatedSecretModal({ secret }: { secret: string }) {
  const { close } = useModal();
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const handleCopy = async () => {
    if (timer.current) clearTimeout(timer.current);
    try {
      await navigator.clipboard.writeText(secret);
      setCopyState("copied");
      timer.current = setTimeout(() => setCopyState("idle"), 2000);
    } catch {
      setCopyState("failed");
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center justify-between gap-3 rounded-2xl border-2 border-dashed border-border bg-foreground/5 py-2.5 pr-2.5 pl-4">
        <code className="min-w-0 font-mono text-sm break-all text-foreground select-all">{secret}</code>
        <button
          type="button"
          onClick={handleCopy}
          aria-label={copyState === "copied" ? "Clave copiada" : "Copiar clave"}
          className="grid size-11 shrink-0 place-items-center rounded-xl text-foreground/85 transition-colors hover:bg-foreground/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground/70"
        >
          {copyState === "copied" ? <Check size={20} aria-hidden="true" /> : <Copy size={20} aria-hidden="true" />}
        </button>
      </div>
      <p role="status" className="text-sm text-foreground/80">
        {copyState === "copied" ? "Clave copiada al portapapeles." : null}
        {copyState === "failed" ? "No pudimos copiarla automáticamente. Seleccionala y copiala a mano." : null}
      </p>
      <p className="text-sm leading-relaxed text-foreground/80">No vas a poder volver a verla. Si la perdés, tenés que crear una clave nueva y desactivar esta.</p>
      <div className="flex justify-end">
        <Button type="button" onClick={close} className="min-w-28">
          Listo
        </Button>
      </div>
    </div>
  );
}
