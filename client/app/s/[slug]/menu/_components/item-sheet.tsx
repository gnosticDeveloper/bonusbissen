"use client";

import { useId, useState } from "react";
import { Check, Minus, Plus, X } from "lucide-react";
import { ModalDescription, ModalTitle, useModal } from "@/components/modal";
import { useToast } from "@/components/toast";
import { useCart } from "@/lib/cart/store";
import { brandColorVars } from "@/lib/helpers/color";
import { formatMenuPrice } from "@/lib/helpers/menu";
import {
  buildLine,
  clampQuantity,
  groupRuleLabel,
  groupSatisfied,
  isSingleChoice,
  missingGroups,
  toggleOption,
  unitPrice,
  type Selection,
} from "@/lib/helpers/menu-order";
import { cn } from "@/lib/helpers/utils";
import type { MenuItem, MenuOptionGroup } from "@/lib/types/menu";
import { ORDER_LIMITS } from "@/lib/types/order";

const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground/70";

/**
 * The item's detail as a bottom sheet: description, its option groups, a note and the quantity.
 * "Agregar" stays disabled until every required group has its picks. The modal renders outside
 * the menu layout, so the storefront color is applied again here.
 */
export function ItemSheet({ item, storefrontId, brandColor }: { item: MenuItem; storefrontId: string; brandColor: string | null }) {
  const { close } = useModal();
  const notify = useToast();
  const cart = useCart(storefrontId);
  const [selection, setSelection] = useState<Selection>({});
  const [quantity, setQuantity] = useState(1);
  const [note, setNote] = useState("");
  const noteId = useId();
  const statusId = useId();

  const missing = missingGroups(item, selection);
  const complete = missing.length === 0;
  const total = unitPrice(item, selection) * quantity;

  const handleAdd = () => {
    if (!complete) return;
    const added = cart.add(buildLine(item, selection, quantity, note));
    if (!added) {
      notify("Tu pedido llegó al máximo de productos distintos. Revisalo antes de agregar más.", "error");
      return;
    }
    notify(quantity === 1 ? `Agregaste ${item.name} a tu pedido` : `Agregaste ${quantity} × ${item.name} a tu pedido`);
    close();
  };

  return (
    <div style={brandColorVars(brandColor)} className="flex flex-col">
      <div className="flex items-start gap-3 px-5 pt-4 sm:pt-5">
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <ModalTitle className="text-2xl leading-tight font-bold tracking-[-0.01em] text-balance">{item.name}</ModalTitle>
          {item.description ? (
            <ModalDescription className="text-[15px] leading-normal text-foreground/75">{item.description}</ModalDescription>
          ) : (
            <ModalDescription className="sr-only">Elegí las opciones y la cantidad.</ModalDescription>
          )}
          <p className="mt-1 text-lg font-bold tabular-nums">{formatMenuPrice(item.price)}</p>
        </div>
        <button
          type="button"
          onClick={close}
          aria-label="Cerrar"
          className={cn("grid size-11 shrink-0 place-items-center rounded-full bg-foreground/10 transition-colors hover:bg-foreground/15", FOCUS)}
        >
          <X size={20} aria-hidden="true" />
        </button>
      </div>

      <div className="flex flex-col gap-5 px-5 pt-5 pb-5">
        {item.optionGroups.map((group) => (
          <OptionGroup
            key={group.id}
            group={group}
            picks={selection[group.id] ?? []}
            onChange={(picks) => setSelection((current) => ({ ...current, [group.id]: picks }))}
          />
        ))}

        <div className="flex flex-col gap-2">
          <label htmlFor={noteId} className="text-[15px] font-bold">
            Aclaraciones <span className="font-normal text-foreground/70">(opcional)</span>
          </label>
          <textarea
            id={noteId}
            value={note}
            onChange={(event) => setNote(event.target.value.slice(0, ORDER_LIMITS.noteLength))}
            maxLength={ORDER_LIMITS.noteLength}
            rows={2}
            placeholder="Por ejemplo: sin cebolla"
            className="w-full resize-none rounded-[15px] border border-border bg-background px-3.5 py-3 text-[15px] placeholder:text-foreground/60 focus-visible:border-brand focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-brand/30"
          />
          <p className="self-end text-xs text-foreground/70 tabular-nums">
            {note.length}/{ORDER_LIMITS.noteLength}
          </p>
        </div>
      </div>

      <div className="sticky bottom-0 flex flex-col gap-2 border-t border-border bg-card px-5 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom))]">
        <p id={statusId} aria-live="polite" className="min-h-5 text-[13px] text-foreground/80">
          {complete ? "" : `Elegí ${missing.map((group) => group.name).join(", ")} para continuar.`}
        </p>
        <div className="flex items-center gap-3">
          <QuantityStepper value={quantity} onChange={setQuantity} label={item.name} />
          <button
            type="button"
            onClick={handleAdd}
            disabled={!complete}
            aria-describedby={statusId}
            className={cn(
              "inline-flex h-14 min-w-0 flex-1 items-center justify-between gap-3 rounded-2xl bg-brand px-5 text-[16px] font-bold text-brand-contrast transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45",
              FOCUS,
            )}
          >
            <span className="truncate">Agregar al pedido</span>
            <span className="shrink-0 tabular-nums">{formatMenuPrice(total)}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

function OptionGroup({ group, picks, onChange }: { group: MenuOptionGroup; picks: string[]; onChange: (picks: string[]) => void }) {
  const single = isSingleChoice(group);
  const required = group.minSelect > 0;
  const satisfied = groupSatisfied(group, picks);
  const full = !single && picks.length >= group.maxSelect;

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 flex w-full items-center justify-between gap-3">
        <span className="text-[17px] font-bold">{group.name}</span>
        <span
          className={cn(
            "inline-flex h-6 shrink-0 items-center gap-1 rounded-full px-2.5 text-[11px] font-semibold",
            required && !satisfied ? "bg-brand/20 text-foreground" : "bg-foreground/10 text-foreground/80",
          )}
        >
          {required && satisfied && <Check size={12} aria-hidden="true" />}
          {groupRuleLabel(group)}
        </span>
      </legend>

      <div className="flex flex-col overflow-hidden rounded-[18px] border border-border">
        {group.options.map((option) => {
          const checked = picks.includes(option.id);
          const disabled = !checked && full;
          return (
            <label
              key={option.id}
              className={cn(
                "flex min-h-13 items-center gap-3 border-b border-border px-4 py-2.5 last:border-b-0 has-focus-visible:bg-foreground/5",
                disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer hover:bg-foreground/5",
                checked && "bg-brand/10",
              )}
            >
              <input
                type={single ? "radio" : "checkbox"}
                name={group.id}
                checked={checked}
                disabled={disabled}
                // A new pick goes through onChange. Tapping the chosen radio of an optional
                // group fires no change event, so onClick clears it.
                onChange={() => onChange(toggleOption(group, picks, option.id))}
                onClick={() => {
                  if (single && checked && !required) onChange([]);
                }}
                className="size-5 shrink-0 accent-(--brand,var(--primary))"
              />
              <span className="min-w-0 flex-1 text-[15px] leading-snug">{option.name}</span>
              {option.priceDelta > 0 && <span className="shrink-0 text-[14px] font-semibold text-foreground/80 tabular-nums">+{formatMenuPrice(option.priceDelta)}</span>}
            </label>
          );
        })}
      </div>
      {!single && (
        <p className="text-xs text-foreground/70" aria-live="polite">
          {picks.length} de {group.maxSelect} elegidas
        </p>
      )}
    </fieldset>
  );
}

export function QuantityStepper({
  value,
  onChange,
  label,
  min = 1,
  size = "lg",
}: {
  value: number;
  onChange: (value: number) => void;
  label: string;
  min?: number;
  size?: "md" | "lg";
}) {
  const button = cn(
    "grid place-items-center rounded-full transition-colors hover:bg-foreground/10 disabled:opacity-40 disabled:hover:bg-transparent",
    size === "lg" ? "size-11" : "size-9",
    FOCUS,
  );
  return (
    <div role="group" aria-label={`Cantidad de ${label}`} className={cn("flex shrink-0 items-center rounded-full border border-border bg-background", size === "lg" ? "h-14 px-1.5" : "h-11 px-1")}>
      <button type="button" className={button} onClick={() => onChange(clampQuantity(value - 1))} disabled={value <= min} aria-label="Quitar uno">
        <Minus size={18} aria-hidden="true" />
      </button>
      <span aria-live="polite" className="min-w-7 text-center text-[16px] font-bold tabular-nums">
        {value}
      </span>
      <button
        type="button"
        className={button}
        onClick={() => onChange(clampQuantity(value + 1))}
        disabled={value >= ORDER_LIMITS.maxQuantity}
        aria-label="Agregar uno"
      >
        <Plus size={18} aria-hidden="true" />
      </button>
    </div>
  );
}
