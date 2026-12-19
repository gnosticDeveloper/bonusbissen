"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useReducedMotion } from "motion/react";
import { Armchair, BellRing, Pencil, Plus, QrCode, StickyNote } from "lucide-react";
import { useToast } from "@/components/toast";
import { cn } from "@/lib/helpers/utils";
import type { StorefrontTable } from "@/lib/types/table";
import { Chip, HelpTip, menuButton } from "@/app/d/[slug]/menu/_components/menu-ui";
import type { PendingByTable } from "../actions";
import { TableDialog } from "./table-dialog";
import { TableQrDialog } from "./table-qr-dialog";
import { TablesHeader } from "./tables-header";

type Props = {
  slug: string;
  storefrontId: string;
  storefrontName: string | null;
  initialTables: StorefrontTable[];
  /** `null` when the pending orders couldn't be read: then no table shows a count, and the page says so. */
  pending: PendingByTable | null;
  canEdit: boolean;
};

/**
 * The staff orders page, filtered to one table. NOT IMPLEMENTED YET: the label links here so it
 * keeps working once that page exists. Keep the path and parameter in step with it.
 */
const ordersHref = (slug: string, tableNumber: number) => `/d/${encodeURIComponent(slug)}/pedidos?mesa=${tableNumber}`;

const byNumber = (a: StorefrontTable, b: StorefrontTable) => a.number - b.number;

const pendingText = (count: number, truncated: boolean) => `${count}${truncated ? "+" : ""} ${count === 1 && !truncated ? "pedido pendiente" : "pedidos pendientes"}`;

export function TablesWorkspace({ slug, storefrontId, storefrontName, initialTables, pending, canEdit }: Props) {
  const notify = useToast();
  const reduceMotion = useReducedMotion();
  const [tables, setTables] = useState(() => [...initialTables].sort(byNumber));
  const [dialog, setDialog] = useState<{ open: boolean; table: StorefrontTable | null }>({ open: false, table: null });
  const [qrTable, setQrTable] = useState<StorefrontTable | null>(null);
  const [revealId, setRevealId] = useState<string | null>(null);

  // Bring a just-saved table into view and mark it for a moment.
  useEffect(() => {
    if (!revealId) return;
    document.querySelector(`[data-reveal="${CSS.escape(revealId)}"]`)?.scrollIntoView({ block: "nearest", behavior: reduceMotion ? "auto" : "smooth" });
    const timer = setTimeout(() => setRevealId(null), 2400);
    return () => clearTimeout(timer);
  }, [revealId, reduceMotion]);

  function onSaved(saved: StorefrontTable, created: boolean) {
    setTables((current) => (created ? [...current, saved] : current.map((table) => (table.id === saved.id ? saved : table))).sort(byNumber));
    setDialog({ open: false, table: null });
    notify(created ? `Mesa ${saved.number} creada.` : `Cambios de la mesa ${saved.number} guardados.`);
    setRevealId(saved.id);
  }

  const pendingCount = (table: StorefrontTable) => pending?.counts[table.number] ?? 0;
  const tablesWithPending = tables.filter((table) => pendingCount(table) > 0).length;
  const firstPendingId = tables.find((table) => pendingCount(table) > 0)?.id;

  return (
    <>
      <TablesHeader
        storefrontName={storefrontName}
        actions={
          canEdit && (
            <button type="button" className={menuButton.primary} onClick={() => setDialog({ open: true, table: null })} aria-haspopup="dialog" data-guide="create-table">
              <Plus className="size-4" aria-hidden="true" />
              Nueva mesa
            </button>
          )
        }
      />

      <section aria-labelledby="tables-heading" data-guide="tables-list" className="rounded-2xl border border-border bg-card">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-border px-4 py-2">
          <div className="flex items-center">
            <h2 id="tables-heading" className="text-lg font-bold">
              Mesas del local
            </h2>
            <HelpTip label="Ayuda: la lista de mesas">
              Ordenadas por número. Cada tarjeta muestra el número que lleva el QR, el nombre, la nota para el equipo y si la mesa tiene pedidos pendientes.
            </HelpTip>
          </div>
          <Chip>{tables.length === 1 ? "1 mesa" : `${tables.length} mesas`}</Chip>
          {pending && tablesWithPending > 0 && (
            <Chip className="border-primary/60 bg-primary/10 text-foreground">
              {tablesWithPending === 1 ? "1 con pedidos pendientes" : `${tablesWithPending} con pedidos pendientes`}
            </Chip>
          )}
        </div>

        {!pending && tables.length > 0 && (
          <p role="status" className="mx-4 mt-3 rounded-lg border border-dashed border-border px-3 py-2 text-sm text-foreground/75">
            No pudimos consultar los pedidos pendientes, así que no se muestran en las mesas. Recargá la página para intentar de nuevo.
          </p>
        )}

        {tables.length === 0 ? (
          <div className="flex flex-col items-center px-6 py-12 text-center">
            <span className="grid size-12 place-items-center rounded-2xl bg-primary/10">
              <Armchair className="size-6" aria-hidden="true" />
            </span>
            <p className="mt-4 text-base font-semibold">Todavía no hay mesas en este local</p>
            <p className="mt-1 max-w-sm text-sm leading-relaxed text-foreground/75">
              {canEdit
                ? "Creá una mesa por cada lugar donde tus clientes se sientan. Después descargá su QR y ponelo sobre la mesa."
                : "Cuando alguien que administra el negocio las cargue, las vas a ver acá con sus códigos QR."}
            </p>
            {canEdit && (
              <button type="button" className={cn(menuButton.primary, "mt-5")} onClick={() => setDialog({ open: true, table: null })} aria-haspopup="dialog">
                <Plus className="size-4" aria-hidden="true" />
                Crear la primera mesa
              </button>
            )}
          </div>
        ) : (
          <ul className="grid gap-3 p-3 sm:grid-cols-2 sm:p-4 xl:grid-cols-3">
            {tables.map((table, index) => {
              const count = pendingCount(table);
              const first = index === 0;
              return (
                <li
                  key={table.id}
                  data-reveal={table.id}
                  className={cn(
                    "flex flex-col rounded-xl border bg-background p-4 transition-shadow motion-reduce:transition-none",
                    count > 0 ? "border-primary/70" : "border-border",
                    revealId === table.id && "ring-2 ring-primary ring-offset-2 ring-offset-card",
                  )}
                >
                  <div className="flex items-start gap-3">
                    <span className="grid h-14 min-w-14 shrink-0 place-items-center rounded-xl bg-primary/10 px-2 text-2xl font-bold tabular-nums tracking-tight" data-guide={first ? "table-number" : undefined}>
                      <span className="sr-only">Mesa </span>
                      {table.number}
                    </span>
                    <div className="min-w-0 flex-1 pt-0.5">
                      <h3 className="truncate text-base font-semibold" title={table.name}>
                        {table.name}
                      </h3>
                      {count > 0 ? (
                        <Link
                          href={ordersHref(slug, table.number)}
                          data-guide={table.id === firstPendingId ? "table-pending" : undefined}
                          aria-label={`${pendingText(count, Boolean(pending?.truncated))} en la mesa ${table.number}. Ver pedidos`}
                          className="mt-1.5 inline-flex min-h-8 items-center gap-1.5 rounded-full bg-primary px-3 text-[13px] font-semibold text-primary-foreground transition hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary motion-reduce:transition-none"
                        >
                          <BellRing className="size-3.5" aria-hidden="true" />
                          {pendingText(count, Boolean(pending?.truncated))}
                        </Link>
                      ) : (
                        pending && <p className="mt-1 text-sm text-foreground/65">Sin pedidos pendientes</p>
                      )}
                    </div>
                  </div>

                  {table.staffNote && (
                    <p className="mt-3 flex gap-2 text-sm leading-relaxed text-foreground/80" data-guide={first ? "table-note" : undefined}>
                      <StickyNote className="mt-0.5 size-4 shrink-0 text-foreground/60" aria-hidden="true" />
                      <span className="line-clamp-3 break-words" title={table.staffNote}>
                        <span className="sr-only">Nota para el equipo: </span>
                        {table.staffNote}
                      </span>
                    </p>
                  )}

                  <div className="mt-auto flex gap-2 pt-4">
                    <button
                      type="button"
                      className={cn(menuButton.outline, "flex-1")}
                      onClick={() => setQrTable(table)}
                      aria-haspopup="dialog"
                      aria-label={`Ver y descargar el QR de la mesa ${table.number}`}
                      data-guide={first ? "table-qr" : undefined}
                    >
                      <QrCode className="size-4" aria-hidden="true" />
                      Código QR
                    </button>
                    {canEdit && (
                      <button
                        type="button"
                        className={cn(menuButton.outline, "flex-1")}
                        onClick={() => setDialog({ open: true, table })}
                        aria-haspopup="dialog"
                        aria-label={`Editar la mesa ${table.number}`}
                        data-guide={first ? "table-edit" : undefined}
                      >
                        <Pencil className="size-4" aria-hidden="true" />
                        Editar
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {canEdit && <TableDialog open={dialog.open} table={dialog.table} tables={tables} onClose={() => setDialog({ open: false, table: null })} onSaved={onSaved} />}
      <TableQrDialog table={qrTable} storefrontId={storefrontId} onClose={() => setQrTable(null)} />
    </>
  );
}
