"use client";

import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { useReducedMotion } from "motion/react";
import {
  BadgeCheck,
  Building2,
  Check,
  ChevronDown,
  ClipboardList,
  Coins,
  Gift,
  KeyRound,
  ListFilter,
  Loader2,
  LogOut,
  Settings2,
  ShieldCheck,
  ShoppingCart,
  SlidersHorizontal,
  Store,
  Undo2,
  UserCheck,
  UserCog,
  UserMinus,
  UserPen,
  UserPlus,
  UserRoundPlus,
  UserX,
  Waypoints,
  X,
  XCircle,
  type LucideIcon,
} from "lucide-react";
import { Autocomplete } from "@/components/autocomplete-input";
import { Tooltip } from "@/components/tooltip";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/input";
import type { SearchOptions } from "@/lib/types/paging";
import { cn } from "@/lib/helpers/utils";
import { auditDetailLines, sortAuditRecords } from "@/lib/helpers/traceability";
import type { AuditRecord, AuditUser, OperationType } from "@/lib/types/traceability";
import { getAuditRecords, searchAuditUsers } from "./actions";

type OperationOption = { id: OperationType; label: string; description: string; icon: LucideIcon; color: string };
const OPERATIONS: OperationOption[] = [
  {
    id: "SESSION_REVOKE",
    label: "Revocación de sesiones",
    description: "Se cerraron todas las sesiones de un usuario",
    icon: LogOut,
    color: "bg-slate-500/10 text-slate-700 dark:text-slate-300",
  },
  {
    id: "STAFF_CREATE",
    label: "Alta de personal",
    description: "Se incorporó una cuenta existente al equipo",
    icon: UserRoundPlus,
    color: "bg-blue-500/10 text-blue-700 dark:text-blue-300",
  },
  {
    id: "USER_CREATE",
    label: "Creación de cuenta",
    description: "No disponible en la consulta por negocio",
    icon: UserPlus,
    color: "bg-indigo-500/10 text-indigo-700 dark:text-indigo-300",
  },
  {
    id: "POINTS_GRANT",
    label: "Movimiento de puntos",
    description: "Suma o resta de puntos",
    icon: Coins,
    color: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  },
  {
    id: "POINTS_CORRECTION",
    label: "Corrección de puntos",
    description: "Ajuste de un movimiento anterior",
    icon: SlidersHorizontal,
    color: "bg-amber-500/10 text-amber-800 dark:text-amber-300",
  },
  {
    id: "REWARD_CLAIM",
    label: "Solicitud de recompensa",
    description: "El cliente solicitó un canje",
    icon: Gift,
    color: "bg-violet-500/10 text-violet-700 dark:text-violet-300",
  },
  {
    id: "EXCHANGE_VERIFY",
    label: "Verificación de canje",
    description: "Se verificó el código, sin confirmar la entrega",
    icon: ShieldCheck,
    color: "bg-cyan-500/10 text-cyan-800 dark:text-cyan-300",
  },
  {
    id: "EXCHANGE_APPROVE",
    label: "Entrega de recompensa",
    description: "Se confirmó la entrega del canje",
    icon: BadgeCheck,
    color: "bg-teal-500/10 text-teal-700 dark:text-teal-300",
  },
  {
    id: "EXCHANGE_CANCEL",
    label: "Cancelación por el personal",
    description: "Canje cancelado, con o sin devolución de puntos",
    icon: XCircle,
    color: "bg-red-500/10 text-red-700 dark:text-red-300",
  },
  {
    id: "EXCHANGE_USER_CANCEL",
    label: "Cancelación por el cliente",
    description: "Canje cancelado con devolución de puntos",
    icon: X,
    color: "bg-orange-500/10 text-orange-800 dark:text-orange-300",
  },
  {
    id: "ONLINE_PURCHASE_GRANT",
    label: "Compra online",
    description: "Puntos sumados por una compra en la tienda online",
    icon: ShoppingCart,
    color: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  },
  {
    id: "ONLINE_PURCHASE_REFUND",
    label: "Reembolso de compra online",
    description: "Puntos descontados por el reembolso de una compra online",
    icon: Undo2,
    color: "bg-rose-500/10 text-rose-700 dark:text-rose-300",
  },
  {
    id: "STAFF_ROLE_UPDATE",
    label: "Cambio de rol",
    description: "Se cambió el rol de alguien del personal; tiene que volver a iniciar sesión",
    icon: UserCog,
    color: "bg-blue-500/10 text-blue-700 dark:text-blue-300",
  },
  {
    id: "STAFF_STOREFRONTS_UPDATE",
    label: "Sucursales del personal",
    description: "Se asignaron o quitaron sucursales a alguien del personal",
    icon: Store,
    color: "bg-sky-500/10 text-sky-800 dark:text-sky-300",
  },
  {
    id: "STAFF_DEACTIVATE",
    label: "Baja de personal",
    description: "Alguien dejó de formar parte del equipo",
    icon: UserMinus,
    color: "bg-red-500/10 text-red-700 dark:text-red-300",
  },
  {
    id: "USER_UPDATE",
    label: "Cambio de datos de cuenta",
    description: "Se modificó el nombre o el email de una cuenta",
    icon: UserPen,
    color: "bg-indigo-500/10 text-indigo-700 dark:text-indigo-300",
  },
  {
    id: "USER_DEACTIVATE",
    label: "Desactivación de cuenta",
    description: "Se desactivó una cuenta y se cerraron sus sesiones",
    icon: UserX,
    color: "bg-slate-500/10 text-slate-700 dark:text-slate-300",
  },
  {
    id: "USER_REACTIVATE",
    label: "Reactivación de cuenta",
    description: "Se volvió a activar una cuenta desactivada",
    icon: UserCheck,
    color: "bg-teal-500/10 text-teal-700 dark:text-teal-300",
  },
  {
    id: "PASSWORD_CHANGE",
    label: "Cambio de contraseña",
    description: "No disponible en la consulta por negocio",
    icon: KeyRound,
    color: "bg-slate-500/10 text-slate-700 dark:text-slate-300",
  },
  {
    id: "POINT_PROGRAM_UPDATE",
    label: "Cambio de programa",
    description: "Se modificó el nombre, el estado o el vencimiento de un programa de puntos",
    icon: Settings2,
    color: "bg-violet-500/10 text-violet-700 dark:text-violet-300",
  },
  {
    id: "PROGRAM_STOREFRONTS_UPDATE",
    label: "Sucursales del programa",
    description: "Se sumaron o quitaron sucursales de un programa de puntos",
    icon: Waypoints,
    color: "bg-fuchsia-500/10 text-fuchsia-700 dark:text-fuchsia-300",
  },
  {
    id: "ORGANIZATION_DEACTIVATE",
    label: "Baja del negocio",
    description: "Se dio de baja el negocio y su personal perdió el acceso",
    icon: Building2,
    color: "bg-red-500/10 text-red-700 dark:text-red-300",
  },
];
/** `null` represents «Todos los tipos» (no operation filter). */
const OPERATION_CHOICES: (OperationOption | null)[] = [null, ...OPERATIONS];
const ALL_OPERATIONS_LABEL = "Todos los tipos";
const TYPEAHEAD_RESET_MS = 600;

/** Where the operation list opens and how tall it may be, measured when it opens. */
type ListPlacement = { up: boolean; maxHeight: number };
/** 24rem, the list's height when there is room for it. */
const LIST_PREFERRED_HEIGHT = 384;
/** Gap between trigger and list (`mt-1.5`) plus a margin from the edge of the visible area. */
const LIST_GAP = 6;
const LIST_EDGE = 12;

/** The nearest ancestor that scrolls or clips: the dashboard's content area, or the mobile filter sheet's body. */
function clippingAncestor(element: HTMLElement): HTMLElement | null {
  for (let parent = element.parentElement; parent && parent !== document.body; parent = parent.parentElement) {
    if (/(auto|scroll|hidden|clip)/.test(getComputedStyle(parent).overflowY)) return parent;
  }
  return null;
}

/**
 * Opens the list on the side with more room and caps its height to that room, so it never reaches
 * past the visible area: an absolutely positioned list that does would make the whole page scroll.
 */
function placeList(trigger: HTMLElement): ListPlacement {
  const rect = trigger.getBoundingClientRect();
  const bounds = clippingAncestor(trigger)?.getBoundingClientRect();
  const top = Math.max(bounds?.top ?? 0, 0);
  const bottom = Math.min(bounds?.bottom ?? window.innerHeight, window.innerHeight);
  const below = bottom - rect.bottom - LIST_GAP - LIST_EDGE;
  const above = rect.top - top - LIST_GAP - LIST_EDGE;
  const preferred = Math.min(LIST_PREFERRED_HEIGHT, window.innerHeight * 0.6);

  if (below >= preferred || below >= above) return { up: false, maxHeight: Math.max(0, Math.min(preferred, below)) };
  return { up: true, maxHeight: Math.max(0, Math.min(preferred, above)) };
}
const PAGE_SIZE = 20;
const dateFormatter = new Intl.DateTimeFormat("es-AR", { dateStyle: "short", timeStyle: "medium", timeZone: "America/Argentina/Buenos_Aires" });
const normalize = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("es-AR");


function OperationBadge({ operation, className }: { operation: OperationOption; className?: string }) {
  const Icon = operation.icon;
  return (
    <span className={cn("inline-flex items-center gap-2 rounded-xl px-2.5 py-1.5 text-xs font-semibold", operation.color, className)}>
      <Icon className="size-4 shrink-0" aria-hidden="true" />
      {operation.label}
    </span>
  );
}

function OperationChoice({ operation }: { operation: OperationOption | null }) {
  const Icon = operation?.icon ?? ListFilter;
  return (
    <span className="flex min-w-0 items-center gap-3">
      <span className={`grid size-8 shrink-0 place-items-center rounded-lg ${operation?.color ?? "bg-primary/10 text-foreground/80"}`}>
        <Icon className="size-4" aria-hidden="true" />
      </span>
      <span className="min-w-0 text-left">
        <span className="block text-sm font-medium">{operation?.label ?? ALL_OPERATIONS_LABEL}</span>
        <span className="mt-0.5 block text-xs leading-4 text-foreground/80">{operation?.description ?? "Incluye todas las operaciones disponibles"}</span>
      </span>
    </span>
  );
}

/** Single-select listbox (WAI-ARIA "select-only combobox" style): the trigger opens a focused listbox driven by aria-activedescendant. */
function OperationSelect({
  selected,
  onChange,
  id = "audit-operation",
}: {
  selected: OperationOption | null;
  onChange: (operation: OperationOption | null) => void;
  /** The mobile filter sheet renders a second copy, which needs its own id. */
  id?: string;
}) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const typeahead = useRef({ query: "", timeout: undefined as ReturnType<typeof setTimeout> | undefined });
  const listboxId = useId();
  const optionId = (index: number) => `${listboxId}-option-${index}`;
  const selectedIndex = Math.max(0, OPERATION_CHOICES.findIndex((operation) => (operation?.id ?? null) === (selected?.id ?? null)));
  const lastIndex = OPERATION_CHOICES.length - 1;

  const [placement, setPlacement] = useState<ListPlacement>({ up: false, maxHeight: LIST_PREFERRED_HEIGHT });

  useEffect(() => {
    // preventScroll: focusing must not scroll the page to reveal the list; placement already keeps it in view.
    if (open) listRef.current?.focus({ preventScroll: true });
  }, [open]);

  // The available space changes with the window; keep the open list inside it.
  useEffect(() => {
    if (!open) return;
    const update = () => {
      if (triggerRef.current) setPlacement(placeList(triggerRef.current));
    };
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, [open]);

  useEffect(() => {
    if (open) document.getElementById(`${listboxId}-option-${activeIndex}`)?.scrollIntoView({ block: "nearest" });
  }, [open, activeIndex, listboxId]);

  useEffect(() => {
    const state = typeahead.current;
    return () => clearTimeout(state.timeout);
  }, []);

  function openList(index = selectedIndex) {
    if (triggerRef.current) setPlacement(placeList(triggerRef.current));
    setActiveIndex(index);
    setOpen(true);
  }

  function closeList({ restoreFocus }: { restoreFocus: boolean }) {
    setOpen(false);
    if (restoreFocus) triggerRef.current?.focus();
  }

  function choose(index: number) {
    closeList({ restoreFocus: true });
    if (index !== selectedIndex) onChange(OPERATION_CHOICES[index] ?? null);
  }

  function findByTypeahead(key: string) {
    const state = typeahead.current;
    clearTimeout(state.timeout);
    state.query += normalize(key);
    state.timeout = setTimeout(() => (state.query = ""), TYPEAHEAD_RESET_MS);
    // Repeating the same letter cycles through matches; otherwise search from the current option.
    const cycling = state.query.length > 1 && [...state.query].every((char) => char === state.query[0]);
    const query = cycling ? state.query[0] : state.query;
    const start = cycling || state.query.length === 1 ? activeIndex + 1 : activeIndex;
    for (let offset = 0; offset < OPERATION_CHOICES.length; offset++) {
      const index = (start + offset) % OPERATION_CHOICES.length;
      if (normalize(OPERATION_CHOICES[index]?.label ?? ALL_OPERATIONS_LABEL).startsWith(query)) return index;
    }
    return null;
  }

  function handleTriggerKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (open) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      openList();
    }
  }

  function handleListKeyDown(event: KeyboardEvent<HTMLUListElement>) {
    const moves: Record<string, () => number> = {
      ArrowDown: () => Math.min(activeIndex + 1, lastIndex),
      ArrowUp: () => Math.max(activeIndex - 1, 0),
      Home: () => 0,
      End: () => lastIndex,
      PageDown: () => Math.min(activeIndex + 5, lastIndex),
      PageUp: () => Math.max(activeIndex - 5, 0),
    };
    if (Object.hasOwn(moves, event.key)) {
      event.preventDefault();
      setActiveIndex(moves[event.key]());
    } else if (event.key === "Enter" || (event.key === " " && !typeahead.current.query)) {
      event.preventDefault();
      choose(activeIndex);
    } else if (event.key === "Escape") {
      event.preventDefault();
      closeList({ restoreFocus: true });
    } else if (event.key === "Tab") {
      closeList({ restoreFocus: false });
    } else if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault();
      const match = findByTypeahead(event.key);
      if (match !== null) setActiveIndex(match);
    }
  }

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={triggerRef}
        id={id}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        // Keep focus in the open listbox so its blur handler does not close it before the toggle click.
        onMouseDown={(event) => {
          if (open) event.preventDefault();
        }}
        onClick={() => (open ? closeList({ restoreFocus: true }) : openList())}
        onKeyDown={handleTriggerKeyDown}
        className="flex min-h-14 w-full items-center justify-between gap-3 rounded-lg border border-border bg-background px-3 py-2 text-foreground shadow-sm transition-colors hover:border-primary/50 focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground/70"
      >
        <span className="min-w-0">
          <OperationChoice operation={selected} />
        </span>
        <ChevronDown className={cn("size-4 shrink-0 text-foreground/80 transition-transform motion-reduce:transition-none", open && "rotate-180")} aria-hidden="true" />
      </button>
      {open && (
        <ul
          ref={listRef}
          id={listboxId}
          role="listbox"
          tabIndex={-1}
          aria-label="Tipo de operación"
          aria-activedescendant={optionId(activeIndex)}
          onKeyDown={handleListKeyDown}
          onBlur={(event) => {
            if (!rootRef.current?.contains(event.relatedTarget)) closeList({ restoreFocus: false });
          }}
          style={{ maxHeight: placement.maxHeight }}
          className={cn(
            "absolute inset-x-0 z-50 overflow-y-auto rounded-2xl border border-border bg-card p-1.5 text-foreground shadow-lg outline-none",
            placement.up ? "bottom-full mb-1.5" : "top-full mt-1.5",
          )}
        >
          {OPERATION_CHOICES.map((operation, index) => (
            <li
              key={operation?.id ?? "all"}
              id={optionId(index)}
              role="option"
              aria-selected={index === selectedIndex}
              onMouseDown={(event) => event.preventDefault()}
              onMouseMove={() => {
                if (index !== activeIndex) setActiveIndex(index);
              }}
              onClick={() => choose(index)}
              className={cn(
                "flex cursor-pointer items-center justify-between gap-3 rounded-xl px-3 py-2.5",
                index === selectedIndex && "bg-primary/5",
                index === activeIndex && "bg-primary/10",
              )}
            >
              <OperationChoice operation={operation} />
              <span className="size-4 shrink-0">{index === selectedIndex && <Check className="size-4 text-foreground" aria-hidden="true" />}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function UserIdentity({ user }: { user: AuditUser }) {
  return (
    <div className="min-w-0 space-y-0.5 wrap-break-word">
      <p className="font-medium">{user.name ?? user.username ?? "Usuario no disponible"}</p>
      {user.username && <p className="text-xs text-foreground/80">{user.username}</p>}
    </div>
  );
}

function AuditHelp() {
  return (
    <div className="space-y-4 text-sm leading-relaxed text-foreground/80">
      <section className="space-y-1">
        <h3 className="font-semibold text-foreground">Cómo buscar</h3>
        <p>
          Elegí al menos un filtro: los resultados se actualizan automáticamente cada vez que seleccionás o quitás un valor. Buscá usuarios por nombre o
          email; ambos buscadores incluyen clientes y personal, incluso personal inactivo. Para filtrar por operación, elegí un tipo en el selector.
        </p>
        <p>
          En el celular, los filtros se eligen en un panel: tocá «Elegir filtros» (o «Filtros», si ya elegiste alguno). El botón de abajo del panel te
          dice cuántos registros encontramos y te lleva a verlos. Los filtros activos quedan a la vista arriba de los resultados.
        </p>
        <p>
          Los filtros se combinan con «Y»: si elegís un usuario que realizó la operación y otro afectado, aparecen solo los registros que cumplen
          ambas condiciones. Usá «Quitar» (o la × de un filtro activo, en el celular) para sacar un filtro, «Todos los tipos» para quitar el filtro de
          operación, o «Limpiar filtros» para empezar de nuevo.
        </p>
      </section>
      <section className="space-y-1">
        <h3 className="font-semibold text-foreground">Cómo leer los resultados</h3>
        <p>
          Los registros aparecen del más reciente al más antiguo. La fecha y hora se muestran en horario de Argentina. «Realizó la operación» indica
          quién inició la acción; «Usuarios afectados» muestra sobre quiénes se realizó. En acciones del cliente, puede ser la misma persona en ambos
          lugares.
        </p>
        <p>
          En la computadora los ves en una tabla. En el celular, cada registro es una tarjeta con la fecha y hora, el tipo de operación y quién la hizo:
          tocala para ver los usuarios afectados y el detalle, y volvé a tocarla para cerrarla.
        </p>
        <p>
          Los colores, íconos y nombres identifican el tipo de operación. En «Detalle» podés leer el motivo, la recompensa o la sucursal cuando estén
          disponibles.
        </p>
      </section>
      <section className="space-y-1">
        <h3 className="font-semibold text-foreground">Puntos y canjes</h3>
        <p>
          Un importe con «+» suma puntos y uno negativo los resta. Una corrección indica la diferencia aplicada al movimiento original, no el saldo
          final. Solicitar una recompensa descuenta su costo; verificar el código no confirma la entrega. Confirmar la entrega no suma puntos. En una
          cancelación del personal, revisá si hubo devolución; si cancela el cliente, los puntos se devuelven.
        </p>
      </section>
      <section className="space-y-2">
        <h3 className="font-semibold text-foreground">Tipos de operación</h3>
        <ul className="space-y-2">
          {OPERATIONS.map((operation) => (
            <li key={operation.id} className="space-y-1">
              <OperationBadge operation={operation} />
              <p>{operation.description}.</p>
            </li>
          ))}
        </ul>
      </section>
      <section className="space-y-1">
        <h3 className="font-semibold text-foreground">Alcance de la auditoría</h3>
        <p>
          Esta página es de solo lectura y muestra registros disponibles de tu negocio, no un historial completo de todas las acciones. «Creación
          de cuenta» y «Cambio de contraseña» existen en el sistema, pero no se incluyen en esta consulta por negocio.
        </p>
        <p>
          Los nombres corresponden a los datos actuales, no necesariamente a los del momento de la operación. Si un nombre ya no está disponible,
          lo indicamos en los resultados. La búsqueda no permite encontrar todas las cuentas eliminadas o clientes inactivos.
        </p>
        <p>
          El historial está sujeto a la retención configurada en el sistema. La consulta trae todos los registros y se muestran en páginas de
          20; usá filtros combinados para acotar búsquedas grandes.
        </p>
      </section>
    </div>
  );
}

/* ------------------------------------------------------------------------------------------------
 * Desktop layout (`lg` and up): filters column + results card that fills the viewport height.
 * ---------------------------------------------------------------------------------------------- */

/** Field hints only show on taller screens: below ~736px of height they'd push the filters past the fold. The "?" help explains the same. */
const FILTER_HINT_CLASS = "hidden text-xs leading-5 text-foreground/80 [@media(min-height:46rem)]:block";
/** Sticky header cells need an opaque fill: the same tint as `bg-background/60` over the card, mixed instead of layered. */
const DESKTOP_TH_CLASS =
  "sticky top-0 z-10 bg-[color-mix(in_oklab,var(--color-background)_60%,var(--color-card))] px-3 py-3 font-semibold shadow-[inset_0_-1px_0_var(--color-border)]";
/** Loading, empty and error states, centered in the space the table would take. */
const DESKTOP_STATE_CLASS = "flex flex-1 flex-col items-center justify-center gap-2 px-6 py-10 text-center";

/** Who did it and who it affected, stacked: used when the table is too narrow for separate columns. */
function RecordPeople({ record }: { record: AuditRecord }) {
  return (
    <div className="space-y-2">
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-foreground/70">Realizó</p>
        <UserIdentity user={record.originatingUser} />
      </div>
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-foreground/70">Afectados</p>
        {record.affectedUsers.length ? (
          <div className="space-y-1.5">
            {record.affectedUsers.map((user) => (
              <UserIdentity key={user.id} user={user} />
            ))}
          </div>
        ) : (
          <p className="text-foreground/80">Sin usuarios afectados</p>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------------------------------------
 * Mobile layout (below `lg`). The desktop cards further down stay as they are; these replace them
 * on small screens: results first, filters in a bottom sheet, records as collapsible cards.
 * ---------------------------------------------------------------------------------------------- */

const userName = (user: AuditUser) => user.name ?? user.username ?? "Usuario no disponible";

function formatRecordDate(iso: string): string | null {
  return Number.isNaN(Date.parse(iso)) ? null : dateFormatter.format(new Date(iso));
}

function FilterChip({ label, value, icon, className, onRemove }: { label: string; value: string; icon?: React.ReactNode; className?: string; onRemove: () => void }) {
  return (
    <li className="max-w-full">
      <span className={cn("inline-flex max-w-full items-center gap-1.5 rounded-full py-0.5 pl-3 pr-0.5 text-xs", className ?? "border border-border bg-background text-foreground")}>
        {icon}
        <span className="min-w-0 truncate">
          <span className="opacity-80">{label}: </span>
          <span className="font-semibold">{value}</span>
        </span>
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Quitar filtro ${label}: ${value}`}
          className="grid size-8 shrink-0 place-items-center rounded-full transition-colors hover:bg-foreground/10 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary motion-reduce:transition-none"
        >
          <X className="size-3.5" aria-hidden="true" />
        </button>
      </span>
    </li>
  );
}

type MobileFilterBarProps = {
  originating: AuditUser | null;
  affected: AuditUser | null;
  operation: OperationOption | null;
  onChange: (originating: AuditUser | null, affected: AuditUser | null, operation: OperationOption | null) => void;
  onOpenFilters: () => void;
};

/** The active filters, always in view above the results: each one removable, all of them editable from "Filtros". */
function MobileFilterBar({ originating, affected, operation, onChange, onOpenFilters }: MobileFilterBarProps) {
  const count = [originating, affected, operation].filter(Boolean).length;
  const OperationIcon = operation?.icon;

  return (
    <section aria-label="Filtros activos" className="rounded-2xl border border-border bg-card p-3" data-guide="audit-active-filters">
      <div className="flex items-center justify-between gap-2">
        <Button type="button" variant="outline" onClick={onOpenFilters} aria-haspopup="dialog" className="h-10 rounded-xl px-3" data-guide="audit-filter-button">
          <SlidersHorizontal data-icon="inline-start" />
          Filtros
          <span className="grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1.5 text-[11px] font-bold text-primary-foreground">
            <span className="sr-only">, activos: </span>
            {count}
          </span>
        </Button>
        <Button type="button" variant="ghost" onClick={() => onChange(null, null, null)} className="h-10 rounded-xl px-3">
          Limpiar
        </Button>
      </div>
      <ul className="mt-3 flex flex-wrap gap-2">
        {originating ? <FilterChip label="Realizó" value={userName(originating)} onRemove={() => onChange(null, affected, operation)} /> : null}
        {affected ? <FilterChip label="Afectado" value={userName(affected)} onRemove={() => onChange(originating, null, operation)} /> : null}
        {operation && OperationIcon ? (
          <FilterChip
            label="Tipo"
            value={operation.label}
            icon={<OperationIcon className="size-3.5 shrink-0" aria-hidden="true" />}
            className={cn("font-medium", operation.color)}
            onRemove={() => onChange(originating, affected, null)}
          />
        ) : null}
      </ul>
    </section>
  );
}

function AuditRecordCard({ record, guideTarget }: { record: AuditRecord; guideTarget: boolean }) {
  const metadata = OPERATIONS.find((value) => value.id === record.operationType);
  const date = formatRecordDate(record.createdAt);
  const [firstAffected, ...otherAffected] = record.affectedUsers;
  const details = auditDetailLines(record) ?? [];

  return (
    <li data-guide={guideTarget ? "audit-card" : undefined}>
      <details className="group rounded-2xl border border-border bg-card">
        <summary className="flex cursor-pointer list-none items-start gap-3 rounded-2xl p-4 transition-colors hover:bg-foreground/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary motion-reduce:transition-none [&::-webkit-details-marker]:hidden">
          <span className="flex min-w-0 flex-1 flex-col items-start gap-2">
            <span className="text-xs font-medium text-foreground/80">{date ? <time dateTime={record.createdAt}>{date}</time> : "Fecha no disponible"}</span>
            {metadata ? <OperationBadge operation={metadata} className="max-w-full" /> : <span className="text-sm">Operación no disponible</span>}
            <span className="block w-full min-w-0 text-sm">
              <span className="block truncate">
                <span className="text-foreground/80">Por </span>
                <span className="font-medium">{userName(record.originatingUser)}</span>
              </span>
              {firstAffected ? (
                <span className="block truncate">
                  <span className="text-foreground/80">A </span>
                  <span className="font-medium">{userName(firstAffected)}</span>
                  {otherAffected.length > 0 ? <span className="text-foreground/80"> y {otherAffected.length} más</span> : null}
                </span>
              ) : null}
            </span>
          </span>
          <ChevronDown
            className="mt-0.5 size-4 shrink-0 text-foreground/80 transition-transform duration-200 group-open:rotate-180 motion-reduce:transition-none"
            aria-hidden="true"
          />
        </summary>

        <dl className="space-y-4 border-t border-border px-4 pb-4 pt-3 text-sm">
          <div>
            <dt className="mb-1 text-xs text-foreground/80">Realizó la operación</dt>
            <dd>
              <UserIdentity user={record.originatingUser} />
            </dd>
          </div>
          <div>
            <dt className="mb-1 text-xs text-foreground/80">Usuarios afectados</dt>
            <dd className="space-y-2">
              {record.affectedUsers.length ? (
                record.affectedUsers.map((user) => <UserIdentity key={user.id} user={user} />)
              ) : (
                <span className="text-foreground/80">Sin usuarios afectados</span>
              )}
            </dd>
          </div>
          <div>
            <dt className="mb-1 text-xs text-foreground/80">Detalle</dt>
            <dd>
              {details.length ? (
                <ul className="space-y-1 wrap-break-word text-xs leading-5 text-foreground/80">
                  {details.map((line, index) => (
                    <li key={index} className="whitespace-pre-wrap">
                      {line}
                    </li>
                  ))}
                </ul>
              ) : (
                <span className="text-foreground/80">Sin detalle</span>
              )}
            </dd>
          </div>
        </dl>
      </details>
    </li>
  );
}

type MobileResultsProps = {
  sectionRef: React.Ref<HTMLElement>;
  hasFilters: boolean;
  operation: OperationOption | null;
  records: AuditRecord[] | null;
  visibleRecords: AuditRecord[];
  loading: boolean;
  error: string | null;
  page: number;
  totalPages: number;
  onOpenFilters: () => void;
  onRetry: () => void;
  onPage: (page: number) => void;
};

/** Results first: with no filters yet, this is also where the user is asked to choose them. */
function MobileResults({ sectionRef, hasFilters, operation, records, visibleRecords, loading, error, page, totalPages, onOpenFilters, onRetry, onPage }: MobileResultsProps) {
  const stateClass = "rounded-2xl border border-border bg-card px-5 py-8 text-center";

  return (
    <section ref={sectionRef} aria-labelledby="audit-mobile-results-title" aria-busy={loading} className="flex scroll-mt-4 flex-col gap-3" data-guide="audit-mobile-results">
      <h2 id="audit-mobile-results-title" className="sr-only">
        Registros de auditoría
      </h2>
      <div role="status" aria-live="polite" className="sr-only">
        {loading
          ? "Consultando los registros de auditoría."
          : records
            ? `${records.length} registros encontrados. Página ${records.length ? page + 1 : 0} de ${totalPages}.`
            : "Elegí los filtros para consultar."}
      </div>

      {error ? (
        <div role="alert" className={cn(stateClass, "space-y-2")}>
          <p className="font-semibold">No pudimos consultar la auditoría</p>
          <p className="text-sm text-foreground/80">{error}</p>
          <Button type="button" variant="outline" className="mt-2 h-10 rounded-xl" onClick={onRetry}>
            Reintentar
          </Button>
        </div>
      ) : loading ? (
        <div className={cn(stateClass, "flex items-center justify-center gap-2 text-sm text-foreground/80")}>
          <Loader2 className="size-5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
          Buscando los registros de tu negocio…
        </div>
      ) : !hasFilters ? (
        <div className="rounded-2xl border border-dashed border-border bg-card px-5 py-7 text-center">
          <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-primary/10">
            <ListFilter className="size-5" aria-hidden="true" />
          </span>
          <p className="mt-3 font-semibold">Elegí qué querés revisar</p>
          <p className="mt-1 text-sm leading-relaxed text-foreground/80">
            Para ver registros, elegí al menos un filtro: quién hizo la operación, a quién afectó o el tipo de operación.
          </p>
          <Button type="button" onClick={onOpenFilters} aria-haspopup="dialog" className="mt-4 h-11 w-full rounded-xl" data-guide="audit-filter-button">
            <SlidersHorizontal data-icon="inline-start" />
            Elegir filtros
          </Button>
        </div>
      ) : !records || records.length === 0 ? (
        <div className={cn(stateClass, "space-y-2")}>
          <p className="font-semibold">No encontramos registros con estos filtros</p>
          <p className="text-sm text-foreground/80">
            {operation?.id === "USER_CREATE"
              ? "La creación de cuentas no se incluye en la auditoría por negocio. Probá con otro tipo de operación."
              : "Probá quitando un filtro o buscando otra persona u operación."}
          </p>
        </div>
      ) : (
        <>
          <p className="text-xs text-foreground/80">
            {records.length} {records.length === 1 ? "registro" : "registros"} · Más recientes primero · Hora de Argentina
          </p>
          <ul className="flex flex-col gap-2">
            {visibleRecords.map((record, index) => (
              <AuditRecordCard key={record.operationId} record={record} guideTarget={index === 0} />
            ))}
          </ul>
          {totalPages > 1 ? (
            <nav aria-label="Páginas de registros de auditoría" className="flex items-center justify-between gap-2">
              <Button type="button" variant="outline" className="h-10 rounded-xl" onClick={() => onPage(page - 1)} disabled={page === 0}>
                Anterior
              </Button>
              <p className="text-center text-xs text-foreground/80">
                Página {page + 1} de {totalPages}
              </p>
              <Button type="button" variant="outline" className="h-10 rounded-xl" onClick={() => onPage(page + 1)} disabled={page + 1 >= totalPages}>
                Siguiente
              </Button>
            </nav>
          ) : null}
        </>
      )}
    </section>
  );
}

type MobileFilterSheetProps = {
  dialogRef: React.Ref<HTMLDialogElement>;
  onClose: () => void;
  hasFilters: boolean;
  loading: boolean;
  resultCount: number | null;
  onClear: () => void;
  children: React.ReactNode;
};

/**
 * Bottom sheet with the filter fields. A native `<dialog>` rendered by the page, so the fields stay
 * bound to the page's state while it is open; filters still apply on every change, as on desktop.
 */
function MobileFilterSheet({ dialogRef, onClose, hasFilters, loading, resultCount, onClear, children }: MobileFilterSheetProps) {
  const titleId = useId();
  const primaryLabel = !hasFilters
    ? "Elegí al menos un filtro"
    : loading
      ? "Buscando…"
      : resultCount === null
        ? "Ver resultados"
        : `Ver ${resultCount} ${resultCount === 1 ? "registro" : "registros"}`;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      // A click on the backdrop lands on the dialog element itself.
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="sheet-dialog m-0 mt-auto max-h-[92dvh] w-full max-w-full flex-col overflow-hidden rounded-t-[28px] border-t border-border bg-card p-0 text-foreground shadow-xl backdrop:bg-black/60 open:flex lg:hidden"
    >
      <div className="flex items-start justify-between gap-3 border-b border-border px-5 pb-4 pt-5">
        <div>
          <h2 id={titleId} className="text-lg font-semibold tracking-[-0.02em]">
            Filtrar registros
          </h2>
          <p className="mt-0.5 text-xs text-foreground/80">Elegí al menos uno. Los filtros se combinan y se aplican al instante.</p>
        </div>
        <Button type="button" variant="ghost" size="icon-sm" onClick={onClose} aria-label="Cerrar filtros" className="-mr-1 rounded-full">
          <X />
        </Button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">{children}</div>
      <div className="flex gap-2 border-t border-border px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
        <Button type="button" variant="outline" className="h-11 rounded-xl" onClick={onClear} disabled={!hasFilters}>
          Limpiar
        </Button>
        <Button type="button" className="h-11 flex-1 rounded-xl" onClick={onClose} disabled={!hasFilters} aria-live="polite">
          {primaryLabel}
        </Button>
      </div>
    </dialog>
  );
}

export default function AuditPage() {
  const [originating, setOriginating] = useState<AuditUser | null>(null);
  const [affected, setAffected] = useState<AuditUser | null>(null);
  const [operation, setOperation] = useState<OperationOption | null>(null);
  const [records, setRecords] = useState<AuditRecord[] | null>(null);
  const [knownUsers, setKnownUsers] = useState<AuditUser[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  const requestId = useRef(0);
  const filterSheetRef = useRef<HTMLDialogElement>(null);
  const mobileResultsRef = useRef<HTMLElement>(null);
  const reduceMotion = useReducedMotion();

  const openFilterSheet = () => {
    const dialog = filterSheetRef.current;
    if (dialog && !dialog.open) dialog.showModal();
  };
  const closeFilterSheet = () => filterSheetRef.current?.close();
  const desktopTableRef = useRef<HTMLDivElement>(null);

  /** Desktop pagination: the table scrolls inside its card, so the next page starts at its top. */
  function changeDesktopPage(next: number) {
    setPage(next);
    desktopTableRef.current?.scrollTo({ top: 0 });
  }

  /** Mobile pagination: the next page starts at the top of the results, not where the last one ended. */
  function changeMobilePage(next: number) {
    setPage(next);
    mobileResultsRef.current?.scrollIntoView({ block: "start", behavior: reduceMotion ? "auto" : "smooth" });
  }
  const activeFilterCount = [originating, affected, operation].filter(Boolean).length;
  const hasFilters = activeFilterCount > 0;
  const totalPages = records ? Math.ceil(records.length / PAGE_SIZE) : 0;
  const visibleRecords = records?.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE) ?? [];

  const fetchUsers = useCallback(
    async (options: SearchOptions) => {
      const result = await searchAuditUsers(options);
      const historical = knownUsers.filter((user) => normalize(`${user.name ?? ""} ${user.username ?? ""}`).includes(normalize(options.search)));
      return { ...result, items: [...new Map([...result.items, ...historical].map((user) => [user.id, user])).values()] };
    },
    [knownUsers],
  );

  useEffect(() => () => { requestId.current++; }, []);

  function changeFilters(nextOriginating: AuditUser | null, nextAffected: AuditUser | null, nextOperation: OperationOption | null) {
    setOriginating(nextOriginating);
    setAffected(nextAffected);
    setOperation(nextOperation);
    void loadRecords(nextOriginating, nextAffected, nextOperation);
  }

  function clearFilters() {
    changeFilters(null, null, null);
  }

  async function loadRecords(nextOriginating: AuditUser | null, nextAffected: AuditUser | null, nextOperation: OperationOption | null) {
    // Changing filters invalidates pending requests, even when all filters are cleared.
    const id = ++requestId.current;
    const nextHasFilters = Boolean(nextOriginating || nextAffected || nextOperation);
    setLoading(nextHasFilters);
    setError(null);
    setRecords(null);
    setPage(0);
    if (!nextHasFilters) return;
    try {
      const result = await getAuditRecords({ originatingUserId: nextOriginating?.id, affectedUserId: nextAffected?.id, operationType: nextOperation?.id });
      if (id !== requestId.current) return;
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setRecords(sortAuditRecords(result.data));
      setKnownUsers((current) => [
        ...new Map(
          [...current, ...result.data.flatMap((record) => [record.originatingUser, ...record.affectedUsers])].map((user) => [user.id, user]),
        ).values(),
      ]);
    } catch {
      if (id === requestId.current) setError("No pudimos consultar los registros. Probá de nuevo.");
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }

  return (
    <main className="mx-auto min-h-0 w-full text-foreground lg:flex lg:h-full lg:flex-col">
      <header className="mb-4 shrink-0 lg:mb-4">
        <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-foreground">Programa de fidelización</p>
        <div className="flex items-center gap-2">
          <h1 className="text-3xl font-semibold tracking-tighter sm:text-4xl">Auditoría</h1>
          <Tooltip
            type="modal"
            label="Cómo funciona la auditoría"
            title="Cómo consultar la auditoría"
            description="Una guía para entender los filtros, los movimientos y los canjes."
            content={<AuditHelp />}
          />
        </div>
        <p className="mt-2 text-sm leading-6 text-foreground/80">
          Consultá quién realizó cada operación, a quién afectó y qué cambió en tu negocio.
        </p>
      </header>

      {/* Mobile layout: active filters (when any) above the results; the fields live in a bottom sheet. */}
      <div className="flex flex-col gap-3 lg:hidden">
        {hasFilters ? (
          <MobileFilterBar originating={originating} affected={affected} operation={operation} onChange={changeFilters} onOpenFilters={openFilterSheet} />
        ) : null}
        <MobileResults
          sectionRef={mobileResultsRef}
          hasFilters={hasFilters}
          operation={operation}
          records={records}
          visibleRecords={visibleRecords}
          loading={loading}
          error={error}
          page={page}
          totalPages={totalPages}
          onOpenFilters={openFilterSheet}
          onRetry={() => void loadRecords(originating, affected, operation)}
          onPage={changeMobilePage}
        />
      </div>

      <MobileFilterSheet
        dialogRef={filterSheetRef}
        onClose={closeFilterSheet}
        hasFilters={hasFilters}
        loading={loading}
        resultCount={records ? records.length : null}
        onClear={clearFilters}
      >
        <div className="space-y-5">
          <div className="space-y-2">
            <Label htmlFor="audit-mobile-originating" className="text-xs font-semibold uppercase tracking-[0.12em] text-foreground/80">
              Quién realizó la operación
            </Label>
            <Autocomplete<AuditUser>
              inputId="audit-mobile-originating"
              selected={originating}
              onSelect={(user) => changeFilters(user, affected, operation)}
              onClear={() => changeFilters(null, affected, operation)}
              fetchFn={fetchUsers}
              getId={(user) => user.id}
              displayKeys={["name", "username"]}
              placeholder="Buscar por nombre o email…"
            />
            <p className="text-xs leading-5 text-foreground/80">La persona que inició la acción: puede ser un cliente o personal de una sucursal.</p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="audit-mobile-affected" className="text-xs font-semibold uppercase tracking-[0.12em] text-foreground/80">
              Usuario afectado
            </Label>
            <Autocomplete<AuditUser>
              inputId="audit-mobile-affected"
              selected={affected}
              onSelect={(user) => changeFilters(originating, user, operation)}
              onClear={() => changeFilters(originating, null, operation)}
              fetchFn={fetchUsers}
              getId={(user) => user.id}
              displayKeys={["name", "username"]}
              placeholder="Buscar por nombre o email…"
            />
            <p className="text-xs leading-5 text-foreground/80">La persona sobre la que se realizó la operación.</p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="audit-mobile-operation" className="text-xs font-semibold uppercase tracking-[0.12em] text-foreground/80">
              Tipo de operación
            </Label>
            <OperationSelect id="audit-mobile-operation" selected={operation} onChange={(value) => changeFilters(originating, affected, value)} />
            <p className="text-xs leading-5 text-foreground/80">Elegí «Todos los tipos» para no filtrar por operación.</p>
          </div>
          {operation?.id === "USER_CREATE" && (
            <p className="rounded-xl bg-amber-500/10 p-3 text-sm text-foreground">
              La creación de cuentas no se incluye en la auditoría por negocio. Esta operación no va a devolver registros.
            </p>
          )}
        </div>
      </MobileFilterSheet>


      {/*
        Desktop layout: filters on the left, results on the right. The page fills the viewport and only
        the table scrolls, inside its card. The table adapts to the results card's width (container
        queries), not the window: 2 columns when narrow, 3 in between, 5 when there is room.
      */}
      <div className="hidden min-h-88 gap-5 lg:grid lg:flex-1 lg:grid-cols-[18rem_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)] 2xl:grid-cols-[20rem_minmax(0,1fr)]">
        <Card className="flex min-h-0 flex-col rounded-3xl border-border bg-card shadow-[0_14px_40px_rgba(25,24,23,0.06)]" data-guide="audit-filters">
          <CardHeader className="border-b border-border px-5 py-4">
            <CardTitle className="flex items-center gap-3 text-base tracking-[-0.02em]">
              <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary/10">
                <ListFilter className="size-4" aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block">Filtros</span>
                <span className="mt-0.5 block text-xs font-normal text-foreground/80">Elegí al menos uno. Se combinan.</span>
              </span>
              {hasFilters ? (
                <span className="shrink-0 rounded-full bg-primary px-2 py-0.5 text-[11px] font-bold text-primary-foreground">
                  {activeFilterCount} {activeFilterCount === 1 ? "activo" : "activos"}
                </span>
              ) : null}
            </CardTitle>
          </CardHeader>
          <CardContent className="flex-1 space-y-4 px-5 py-5">
            <div className="space-y-1.5">
              <Label htmlFor="audit-originating" className="text-xs font-semibold uppercase tracking-[0.12em] text-foreground/80">
                Quién realizó la operación
              </Label>
              <Autocomplete<AuditUser>
                inputId="audit-originating"
                selected={originating}
                onSelect={(user) => changeFilters(user, affected, operation)}
                onClear={() => changeFilters(null, affected, operation)}
                fetchFn={fetchUsers}
                getId={(user) => user.id}
                displayKeys={["name", "username"]}
                placeholder="Buscar por nombre o email…"
              />
              <p className={FILTER_HINT_CLASS}>La persona que inició la acción: puede ser un cliente o personal de una sucursal.</p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="audit-affected" className="text-xs font-semibold uppercase tracking-[0.12em] text-foreground/80">
                Usuario afectado
              </Label>
              <Autocomplete<AuditUser>
                inputId="audit-affected"
                selected={affected}
                onSelect={(user) => changeFilters(originating, user, operation)}
                onClear={() => changeFilters(originating, null, operation)}
                fetchFn={fetchUsers}
                getId={(user) => user.id}
                displayKeys={["name", "username"]}
                placeholder="Buscar por nombre o email…"
              />
              <p className={FILTER_HINT_CLASS}>La persona sobre la que se realizó la operación.</p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="audit-operation" className="text-xs font-semibold uppercase tracking-[0.12em] text-foreground/80">
                Tipo de operación
              </Label>
              <OperationSelect selected={operation} onChange={(value) => changeFilters(originating, affected, value)} />
              <p className={FILTER_HINT_CLASS}>Elegí «Todos los tipos» para no filtrar por operación.</p>
            </div>
          </CardContent>
          <div className="shrink-0 border-t border-border px-5 py-3">
            <Button type="button" variant="outline" className="w-full rounded-xl" onClick={clearFilters} disabled={!hasFilters}>
              Limpiar filtros
            </Button>
          </div>
        </Card>

        <Card className="@container flex min-h-0 flex-col overflow-hidden rounded-3xl border-border bg-card shadow-[0_14px_40px_rgba(25,24,23,0.06)]" data-guide="audit-records">
          <CardHeader className="shrink-0 border-b border-border px-5 py-4">
            <CardTitle className="flex items-center gap-3 text-base tracking-[-0.02em]">
              <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary/10">
                <ClipboardList className="size-4" aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block">Registros de auditoría</span>
                <span className="mt-0.5 block text-xs font-normal text-foreground/80">Más recientes primero · Fecha y hora de Argentina · Solo lectura</span>
              </span>
              {records && records.length > 0 && !loading ? (
                <span className="shrink-0 text-sm font-normal text-foreground/80">
                  <span className="font-semibold text-foreground">{records.length}</span> {records.length === 1 ? "registro" : "registros"}
                </span>
              ) : null}
            </CardTitle>
          </CardHeader>
          <CardContent className="flex min-h-0 flex-1 flex-col p-0" aria-busy={loading}>
            <div role="status" aria-live="polite" className="sr-only">
              {loading
                ? "Consultando los registros de auditoría."
                : records
                  ? `${records.length} registros encontrados. Página ${records.length ? page + 1 : 0} de ${totalPages}.`
                  : "Elegí los filtros para consultar."}
            </div>
            {error ? (
              <div role="alert" className={DESKTOP_STATE_CLASS}>
                <p className="font-semibold">No pudimos consultar la auditoría</p>
                <p className="text-sm text-foreground/80">{error}</p>
                <Button type="button" variant="outline" className="mt-2 rounded-xl" onClick={() => void loadRecords(originating, affected, operation)}>
                  Reintentar
                </Button>
              </div>
            ) : loading ? (
              <div className={cn(DESKTOP_STATE_CLASS, "flex-row gap-2 text-sm text-foreground/80")}>
                <Loader2 className="size-5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                Buscando los registros de tu negocio…
              </div>
            ) : records === null ? (
              <div className={DESKTOP_STATE_CLASS}>
                <span className="grid size-12 place-items-center rounded-2xl bg-primary/10">
                  <ListFilter className="size-5" aria-hidden="true" />
                </span>
                <p className="mt-1 font-semibold">Empezá por una búsqueda</p>
                <p className="max-w-sm text-sm text-foreground/80">
                  Elegí un usuario o un tipo de operación en los filtros de la izquierda. Los registros se muestran automáticamente.
                </p>
              </div>
            ) : records.length === 0 ? (
              <div className={DESKTOP_STATE_CLASS}>
                <p className="font-semibold">No encontramos registros con estos filtros</p>
                <p className="max-w-sm text-sm text-foreground/80">
                  {operation?.id === "USER_CREATE"
                    ? "La creación de cuentas no se incluye en la auditoría por negocio. Probá con otro tipo de operación."
                    : "Probá quitando un filtro o buscando otra persona u operación."}
                </p>
              </div>
            ) : (
              <>
                <div ref={desktopTableRef} className="min-h-0 flex-1 overflow-y-auto">
                  <table className="w-full table-fixed text-left text-sm">
                    <caption className="sr-only">
                      Operaciones de tu negocio que cumplen los filtros seleccionados, ordenadas de más reciente a más antigua.
                    </caption>
                    <thead className="text-xs text-foreground/80">
                      <tr>
                        <th scope="col" className={cn(DESKTOP_TH_CLASS, "w-40 pl-5 @xl:w-44 @5xl:w-36")}>
                          Fecha y hora<span className="@5xl:hidden"> · Operación</span>
                        </th>
                        <th scope="col" className={cn(DESKTOP_TH_CLASS, "hidden w-52 @5xl:table-cell")}>
                          Operación
                        </th>
                        <th scope="col" className={cn(DESKTOP_TH_CLASS, "hidden w-44 @xl:table-cell")}>
                          <span className="@5xl:hidden">Personas</span>
                          <span className="hidden @5xl:inline">Realizó la operación</span>
                        </th>
                        <th scope="col" className={cn(DESKTOP_TH_CLASS, "hidden w-44 @5xl:table-cell")}>
                          Usuarios afectados
                        </th>
                        <th scope="col" className={cn(DESKTOP_TH_CLASS, "pr-5")}>
                          <span className="@xl:hidden">Personas y detalle</span>
                          <span className="hidden @xl:inline">Detalle</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {visibleRecords.map((record) => {
                        const metadata = OPERATIONS.find((value) => value.id === record.operationType);
                        const date = formatRecordDate(record.createdAt);
                        const details = auditDetailLines(record) ?? [];
                        return (
                          <tr key={record.operationId} className="align-top transition-colors hover:bg-primary/5">
                            <td className="py-4 pl-5 pr-3 text-xs">
                              {date ? <time dateTime={record.createdAt}>{date}</time> : "Fecha no disponible"}
                              <div className="mt-2 @5xl:hidden">
                                {metadata ? <OperationBadge operation={metadata} className="max-w-full" /> : "Operación no disponible"}
                              </div>
                            </td>
                            <td className="hidden px-3 py-4 @5xl:table-cell">
                              {metadata ? <OperationBadge operation={metadata} className="max-w-full" /> : "Operación no disponible"}
                            </td>
                            <td className="hidden px-3 py-4 @xl:table-cell">
                              <div className="@5xl:hidden">
                                <RecordPeople record={record} />
                              </div>
                              <div className="hidden @5xl:block">
                                <UserIdentity user={record.originatingUser} />
                              </div>
                            </td>
                            <td className="hidden space-y-3 px-3 py-4 @5xl:table-cell">
                              {record.affectedUsers.length ? (
                                record.affectedUsers.map((user) => <UserIdentity key={user.id} user={user} />)
                              ) : (
                                <span className="text-foreground/80">Sin usuarios afectados</span>
                              )}
                            </td>
                            <td className="py-4 pl-3 pr-5">
                              <div className="mb-3 @xl:hidden">
                                <RecordPeople record={record} />
                              </div>
                              {details.length ? (
                                <ul className="space-y-1 wrap-break-word text-xs leading-5 text-foreground/80">
                                  {details.map((line, index) => (
                                    <li key={index} className="whitespace-pre-wrap">
                                      {line}
                                    </li>
                                  ))}
                                </ul>
                              ) : null}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <nav
                  aria-label="Páginas de registros de auditoría"
                  className="flex shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t border-border px-5 py-3"
                >
                  <p className="text-xs text-foreground/80">
                    Mostrando {page * PAGE_SIZE + 1}–{Math.min((page + 1) * PAGE_SIZE, records.length)} de {records.length} · Página {page + 1} de{" "}
                    {totalPages}
                  </p>
                  {totalPages > 1 ? (
                    <div className="flex gap-2">
                      <Button type="button" variant="outline" size="sm" onClick={() => changeDesktopPage(page - 1)} disabled={page === 0}>
                        Anterior
                      </Button>
                      <Button type="button" variant="outline" size="sm" onClick={() => changeDesktopPage(page + 1)} disabled={page + 1 >= totalPages}>
                        Siguiente
                      </Button>
                    </div>
                  ) : null}
                </nav>
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
