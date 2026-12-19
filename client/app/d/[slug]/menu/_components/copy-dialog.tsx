"use client";

import { useId, useRef, useState } from "react";
import { Copy } from "lucide-react";
import type { Storefront } from "@/lib/types/storefront";
import { cn } from "@/lib/helpers/utils";
import { Spinner } from "@/components/spinner";
import { copyMenuTo } from "../actions";
import { MenuDialog } from "./menu-dialog";
import { FormAlert, HelpTip, menuButton } from "./menu-ui";

/** Copies this storefront's whole menu into another storefront of the organization that has none yet. */
export function CopyDialog({
  open,
  currentName,
  targets,
  onClose,
  onCopied,
}: {
  open: boolean;
  currentName: string;
  targets: Storefront[];
  onClose: () => void;
  onCopied: (target: Storefront) => void;
}) {
  const [session, setSession] = useState({ open, key: 0 });
  if (session.open !== open) setSession({ open, key: open ? session.key + 1 : session.key });
  return <CopyForm key={session.key} open={open} currentName={currentName} targets={targets} onClose={onClose} onCopied={onCopied} />;
}

function CopyForm({ open, currentName, targets, onClose, onCopied }: { open: boolean; currentName: string; targets: Storefront[]; onClose: () => void; onCopied: (target: Storefront) => void }) {
  const radioName = useId();
  const inFlight = useRef(false);
  const [targetId, setTargetId] = useState<string | null>(null);
  const [copying, setCopying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const target = targets.find((storefront) => storefront.id === targetId) ?? null;

  async function copy() {
    if (!target) {
      setError("Elegí a qué sucursal querés copiar el menú.");
      return;
    }
    if (inFlight.current) return;
    inFlight.current = true;
    setCopying(true);
    setError(null);
    try {
      const result = await copyMenuTo(target.id);
      if (result.ok) onCopied(target);
      else setError(result.error);
    } catch {
      setError("No sabemos si se copió: se cortó la conexión. Revisá el menú de esa sucursal antes de volver a intentar.");
    } finally {
      inFlight.current = false;
      setCopying(false);
    }
  }

  return (
    <MenuDialog
      open={open}
      onClose={onClose}
      busy={copying}
      size="sm"
      title="Copiar el menú a otra sucursal"
      description={`Se copian todas las secciones, categorías, platos y opciones de ${currentName}. Después podés editar cada menú por separado.`}
      footer={
        <div className="flex justify-end gap-2.5">
          <button type="button" className={menuButton.outline} onClick={onClose} disabled={copying}>
            Cancelar
          </button>
          <button type="button" className={menuButton.primary} onClick={() => void copy()} disabled={copying || targets.length === 0}>
            {copying ? <Spinner /> : <Copy className="size-4" aria-hidden="true" />}
            {copying ? "Copiando…" : "Copiar menú"}
          </button>
        </div>
      }
    >
      {targets.length === 0 ? (
        <p className="text-[15px] leading-relaxed">Tu negocio no tiene otras sucursales. Cuando cargues otra en Mi negocio, vas a poder copiarle este menú.</p>
      ) : (
        <fieldset className="grid gap-3">
          <legend className="mb-1 flex items-center text-[15px] font-semibold">
            ¿A qué sucursal?
            <HelpTip label="Ayuda: a qué sucursales se puede copiar" className="-my-2">
              Solo a una sucursal que todavía no tenga menú. Si ya tiene uno, primero eliminá sus secciones.
            </HelpTip>
          </legend>
          <div className="grid gap-2">
            {targets.map((storefront) => (
              <label
                key={storefront.id}
                className={cn(
                  "flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border px-3.5 py-2 text-[15px] transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary motion-reduce:transition-none",
                  storefront.id === targetId ? "border-primary bg-primary/10 font-semibold" : "border-border hover:bg-foreground/5",
                )}
              >
                <input
                  type="radio"
                  name={radioName}
                  value={storefront.id}
                  checked={storefront.id === targetId}
                  onChange={() => setTargetId(storefront.id)}
                  disabled={copying}
                  className="size-4 accent-(--primary)"
                />
                <span className="min-w-0 flex-1 truncate">{storefront.name}</span>
                {!storefront.active && <span className="text-sm text-foreground/65">Inactiva</span>}
              </label>
            ))}
          </div>
          <FormAlert message={error} />
        </fieldset>
      )}
    </MenuDialog>
  );
}
