"use client";

import { Clock, MapPin, Globe, Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Storefront } from "@/lib/types/storefront";
import { deactivateStorefront } from "@/app/d/[slug]/(admin-only)/mi-negocio/actions";
import { useModal } from "./modal";
import { ActionsMenu } from "./actions-menu";
import { summarizeWeek } from "@/lib/helpers/opening-hours";

export function StorefrontCard({ storefront, onEdit, onEditHours }: { storefront: Storefront; onEdit: () => void; onEditHours: () => void }) {
  const { open, close, runWithStatus } = useModal();

  // runWithStatus swaps the confirmation for a loading view, so the button
  // can't be pressed twice, then shows the backend's answer.
  const confirmDeactivation = () =>
    runWithStatus(() => deactivateStorefront(storefront.id), {
      loading: { title: "Desactivando sucursal", description: `Estamos desactivando "${storefront.name}".` },
      success: { title: "Sucursal desactivada", description: `"${storefront.name}" ya no aparece para tus clientes.` },
      errorTitle: "No pudimos desactivar la sucursal",
    });

  const handleDeactivate = () => {
    open(
      <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
        <Button type="button" variant="outline" onClick={close}>
          Cancelar
        </Button>
        <Button type="button" variant="destructive" onClick={() => void confirmDeactivation()}>
          Desactivar sucursal
        </Button>
      </div>,
      {
        title: "¿Desactivar esta sucursal?",
        description: `"${storefront.name}" va a dejar de aparecer para tus clientes. Podés volver a activarla desde Editar.`,
      },
    );
  };

  // Online storefronts have no opening hours (the backend refuses them), so they get no schedule or "Horarios".
  const schedule = storefront.online ? "" : summarizeWeek(storefront.hours).join(" · ");

  return (
    <div className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-background px-4 py-3.5">
      <div className="flex items-center gap-3 min-w-0">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary/10 text-foreground">
          {storefront.online ? <Globe className="size-4" /> : <MapPin className="size-4" />}
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">{storefront.name}</p>
          <p className="truncate text-xs text-foreground/80">
            {storefront.category ?? (storefront.online ? "Online" : "Local físico")}
            {!storefront.active && " · Inactiva"}
          </p>
          {!storefront.online && (
            <p className="mt-0.5 flex items-center gap-1 text-xs text-foreground/80" title={schedule || undefined}>
              <Clock className="size-3 shrink-0" aria-hidden="true" />
              <span className="truncate">{schedule || "Sin horarios cargados"}</span>
            </p>
          )}
        </div>
      </div>
      {/* A menu, not labelled buttons, so the name and schedule keep the row's width. The "Horarios" tip anchors here, on the first card. */}
      <div className="shrink-0" data-guide="storefront-hours">
        <ActionsMenu
          label={`Acciones de ${storefront.name}`}
          items={[
            { label: "Editar", icon: <Pencil />, onSelect: onEdit },
            ...(storefront.online ? [] : [{ label: "Horarios", icon: <Clock />, onSelect: onEditHours }]),
            ...(storefront.active ? [{ label: "Desactivar", icon: <Trash2 />, onSelect: handleDeactivate, destructive: true }] : []),
          ]}
        />
      </div>
    </div>
  );
}
