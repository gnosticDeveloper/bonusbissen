"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Clock, Info, ShoppingBag, Trash2 } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { Spinner } from "@/components/spinner";
import { Skeleton } from "@/components/ui/skeleton";
import { useCart } from "@/lib/cart/store";
import { formatMenuPrice } from "@/lib/helpers/menu";
import {
  cartCount,
  cartTotal,
  lineTotal,
  lineUnitPrice,
  reconcileCart,
  toOrderRequest,
  type CartLine,
  type ReconcileResult,
} from "@/lib/helpers/menu-order";
import { cn } from "@/lib/helpers/utils";
import type { Menu } from "@/lib/types/menu";
import { createCheckout } from "../actions";
import { QuantityStepper } from "./item-sheet";
import type { MenuStorefront } from "./types";
import { useOrderingClosed } from "./use-ordering-closed";

const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground/70";

type CheckoutError = { message: string } | null;
type Notice = { removed: string[]; changed: boolean } | null;

/** Only a secure link is followed; anything else from the server is treated as a failure. */
function safeCheckoutUrl(raw: string): string | null {
  try {
    const url = new URL(raw);
    return url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

export function CartView({ menu, storefront, signedIn }: { menu: Menu; storefront: MenuStorefront; signedIn: boolean }) {
  const cart = useCart(storefront.id);
  const { closed, label: closedLabel } = useOrderingClosed(storefront.openStatus);
  const [reconciled, setReconciled] = useState<ReconcileResult | null>(null);
  const [error, setError] = useState<CheckoutError>(null);
  const [pending, startTransition] = useTransition();
  const [redirecting, setRedirecting] = useState(false);
  const menuHref = `/s/${storefront.id}/menu`;
  const router = useRouter();

  // Once the saved cart is read, check it against the live menu once: what can't be ordered
  // anymore is dropped, names and prices are refreshed, and the customer is told what changed.
  const { hydrated, lines, replace } = cart;
  if (hydrated && reconciled === null) setReconciled(reconcileCart(lines, menu));
  const outdated = reconciled !== null && (reconciled.removed.length > 0 || reconciled.changed);
  useEffect(() => {
    if (reconciled && outdated) replace(reconciled.lines);
  }, [reconciled, outdated, replace]);
  const notice: Notice = outdated ? { removed: reconciled.removed, changed: reconciled.changed } : null;

  const busy = pending || redirecting;
  const count = cartCount(cart.lines);

  const handleCheckout = () => {
    if (busy || closed || cart.lines.length === 0) return;
    setError(null);
    startTransition(async () => {
      try {
        const result = await createCheckout(toOrderRequest(storefront.id, cart.lines));
        if (!result.ok) {
          setError({ message: result.error });
          return;
        }
        const url = safeCheckoutUrl(result.data.checkoutUrl);
        if (!url) {
          setError({ message: "No pudimos abrir el pago. Probá de nuevo en un momento." });
          return;
        }
        // The cart stays until payment is confirmed: coming back from Mercado Pago without paying keeps it.
        setRedirecting(true);
        window.location.assign(url);
      } catch {
        setError({ message: "No pudimos confirmar tu pedido. Revisá tu conexión antes de intentar de nuevo." });
      }
    });
  };

  return (
    <>
      <header className="flex items-center gap-2 px-3 pt-4 pb-2">
        <Link
          href={menuHref}
          // Back in history, so menu → cart → back doesn't stack up entries. Opened straight on the
          // cart (no previous entry), it replaces it with the menu: no loop either way.
          replace
          onClick={(event) => {
            if (window.history.length <= 1) return;
            event.preventDefault();
            router.back();
          }}
          aria-label="Volver al menú"
          className={cn("grid size-11 place-items-center rounded-full hover:bg-foreground/10", FOCUS)}
        >
          <ArrowLeft size={22} aria-hidden="true" />
        </Link>
        <div className="min-w-0">
          <h1 className="text-[22px] font-bold leading-tight tracking-[-0.01em]">Tu pedido</h1>
          <p className="truncate text-[13px] text-foreground/75">{storefront.name}</p>
        </div>
      </header>

      <main className="flex flex-col gap-4 px-5 pt-2 pb-[calc(11rem+env(safe-area-inset-bottom))]">
        {notice && (
          <div role="status" className="flex items-start gap-2.5 rounded-[18px] bg-amber-500/15 px-4 py-3 text-[14px] leading-normal">
            <Info size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
            <div className="flex flex-col gap-1">
              {notice.removed.length > 0 && (
                <p>
                  Sacamos de tu pedido lo que ya no está disponible o cambió sus opciones: <strong className="font-bold">{notice.removed.join(", ")}</strong>.
                </p>
              )}
              {notice.changed && <p>Actualizamos nombres y precios con el menú de hoy.</p>}
            </div>
          </div>
        )}

        {!cart.hydrated ? (
          <div className="flex flex-col gap-3" aria-hidden="true">
            <Skeleton className="h-24 rounded-[20px]" />
            <Skeleton className="h-24 rounded-[20px]" />
          </div>
        ) : cart.lines.length === 0 ? (
          <div className="flex flex-col gap-4">
            <EmptyState icon={ShoppingBag} title="Tu pedido está vacío" description="Elegí productos del menú y van a aparecer acá." />
            <Link
              href={menuHref}
              className={cn("inline-flex h-12 items-center justify-center rounded-2xl bg-brand px-5 text-[16px] font-bold text-brand-contrast hover:opacity-90", FOCUS)}
            >
              Ver el menú
            </Link>
          </div>
        ) : (
          <ul className="flex flex-col gap-3" aria-label="Productos del pedido">
            {cart.lines.map((line) => (
              <li key={line.key}>
                <CartLineCard line={line} disabled={busy} onQuantity={(quantity) => cart.setQuantity(line.key, quantity)} onRemove={() => cart.remove(line.key)} />
              </li>
            ))}
          </ul>
        )}

        {cart.hydrated && cart.lines.length > 0 && (
          <p className="flex items-start gap-2 text-[13px] leading-normal text-foreground/75">
            <Info size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
            {signedIn
              ? "Este pedido va a sumar puntos a tu cuenta cuando se confirme el pago."
              : "Estás pidiendo como invitado: no hace falta una cuenta para pagar, pero este pedido no suma puntos."}
          </p>
        )}
      </main>

      {cart.hydrated && cart.lines.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card/95 backdrop-blur-sm">
          <div className="mx-auto flex max-w-107.5 flex-col gap-2.5 px-5 pt-3.5 pb-[max(1rem,env(safe-area-inset-bottom))]">
            {closed && (
              <p role="status" className="flex items-start gap-2 text-[13px] leading-normal">
                <Clock size={16} className="mt-0.5 shrink-0 text-brand-ink" aria-hidden="true" />
                <span>
                  <strong className="font-bold">{closedLabel}.</strong> Vas a poder pagar cuando el local esté abierto.
                </span>
              </p>
            )}
            {error && (
              <p role="alert" className="rounded-xl bg-red-500/10 px-3.5 py-2.5 text-sm leading-snug">
                {error.message}
              </p>
            )}
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-[15px] text-foreground/80">Total · {count === 1 ? "1 producto" : `${count} productos`}</span>
              <span className="text-[22px] font-bold tabular-nums">{formatMenuPrice(cartTotal(cart.lines))}</span>
            </div>
            <button
              type="button"
              onClick={handleCheckout}
              disabled={busy || closed}
              aria-busy={busy}
              className={cn(
                "inline-flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-brand px-5 text-[17px] font-bold text-brand-contrast transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45",
                FOCUS,
              )}
            >
              {busy ? (
                <>
                  <Spinner />
                  {redirecting ? "Abriendo Mercado Pago…" : "Preparando el pago…"}
                </>
              ) : (
                "Ir a pagar"
              )}
            </button>
            <p className="text-center text-[12px] text-foreground/70">El total final se confirma en Mercado Pago.</p>
          </div>
        </div>
      )}
    </>
  );
}

function CartLineCard({ line, disabled, onQuantity, onRemove }: { line: CartLine; disabled: boolean; onQuantity: (quantity: number) => void; onRemove: () => void }) {
  // Options grouped back by group: "Tamaño: Grande · Extras: Queso, Panceta".
  const groups = new Map<string, { name: string; options: string[] }>();
  for (const option of line.options) {
    const group = groups.get(option.groupId) ?? { name: option.groupName, options: [] };
    group.options.push(option.priceDelta > 0 ? `${option.name} (+${formatMenuPrice(option.priceDelta)})` : option.name);
    groups.set(option.groupId, group);
  }

  return (
    <article className="flex flex-col gap-3 rounded-[20px] border border-border bg-card p-4">
      <div className="flex items-start gap-3">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h2 className="text-[16px] font-bold leading-snug">{line.name}</h2>
          {[...groups.values()].map((group) => (
            <p key={group.name} className="text-[13px] leading-snug text-foreground/75">
              <span className="font-semibold text-foreground/85">{group.name}:</span> {group.options.join(", ")}
            </p>
          ))}
          {line.note && <p className="text-[13px] leading-snug text-foreground/75 italic">“{line.note}”</p>}
          <p className="text-[13px] text-foreground/70 tabular-nums">{formatMenuPrice(lineUnitPrice(line))} c/u</p>
        </div>
        <button
          type="button"
          onClick={onRemove}
          disabled={disabled}
          aria-label={`Quitar ${line.name} del pedido`}
          className={cn("grid size-11 shrink-0 place-items-center rounded-full text-foreground/75 hover:bg-red-500/15 disabled:opacity-40", FOCUS)}
        >
          <Trash2 size={18} aria-hidden="true" />
        </button>
      </div>
      <div className="flex items-center justify-between gap-3">
        <QuantityStepper value={line.quantity} onChange={onQuantity} label={line.name} size="md" />
        <span className="text-[17px] font-bold tabular-nums">{formatMenuPrice(lineTotal(line))}</span>
      </div>
    </article>
  );
}
