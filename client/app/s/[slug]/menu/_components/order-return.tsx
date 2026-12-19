"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CircleAlert, CircleCheck, Clock, RotateCw, X } from "lucide-react";
import { Spinner } from "@/components/spinner";
import { useCart } from "@/lib/cart/store";
import { formatMenuPrice } from "@/lib/helpers/menu";
import { cn } from "@/lib/helpers/utils";
import type { OrderStatusResponse } from "@/lib/types/order";
import { getOrderStatus } from "../actions";

const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground/70";

/**
 * Mercado Pago confirms a payment to the backend with a webhook, which can arrive after the
 * customer is back. While the order still reads PENDING_PAYMENT it is read again, less often each
 * time, for about a minute and a half; after that the customer can check again by hand.
 */
const POLL_DELAYS_MS = [1500, 2500, 4000, 6000, 8000, 10000, 12000, 15000, 15000, 15000];

type State =
  | { kind: "loading" }
  | { kind: "ready"; order: OrderStatusResponse; waiting: boolean }
  | { kind: "error"; message: string };

/**
 * Where Mercado Pago sends the customer back (`?order=<id>`, whatever happened at checkout). The
 * query says nothing about the payment: the status always comes from the backend. The cart is
 * emptied only when the paid order is the one this cart opened.
 */
export function OrderReturn({ orderId, storefrontId }: { orderId: string; storefrontId: string }) {
  const router = useRouter();
  const { hydrated, checkoutOrderId, clear } = useCart(storefrontId);
  const [state, setState] = useState<State>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);
  const cleared = useRef(false);

  const menuHref = `/s/${storefrontId}/menu`;
  const dismiss = useCallback(() => router.replace(menuHref, { scroll: false }), [router, menuHref]);

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    async function read(poll: number) {
      let result: Awaited<ReturnType<typeof getOrderStatus>>;
      try {
        result = await getOrderStatus(orderId);
      } catch {
        result = { ok: false, error: "No pudimos consultar tu pedido. Revisá tu conexión." };
      }
      if (cancelled) return;
      if (!result.ok) {
        setState({ kind: "error", message: result.status === 404 ? "No encontramos este pedido." : result.error });
        return;
      }
      if (result.data.storefrontId !== storefrontId) {
        setState({ kind: "error", message: "Este pedido es de otro local." });
        return;
      }
      const unpaid = result.data.status === "PENDING_PAYMENT";
      const delay = POLL_DELAYS_MS[poll];
      setState({ kind: "ready", order: result.data, waiting: unpaid && delay !== undefined });
      if (unpaid && delay !== undefined) timer = setTimeout(() => void read(poll + 1), delay);
    }

    void read(0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [orderId, storefrontId, attempt]);

  const paid = state.kind === "ready" && (state.order.status === "PENDING" || state.order.status === "CONFIRMED");

  // Paid: the cart that opened this order is done (its table too). Any other cart is left alone.
  useEffect(() => {
    if (!paid || !hydrated || cleared.current || checkoutOrderId !== orderId) return;
    cleared.current = true;
    clear();
  }, [paid, hydrated, checkoutOrderId, orderId, clear]);

  const checkAgain = () => {
    setState({ kind: "loading" });
    setAttempt((current) => current + 1);
  };

  if (state.kind === "loading") {
    return (
      <Banner tone="neutral" onDismiss={dismiss}>
        <p className="flex items-center gap-2 font-semibold">
          <Spinner /> Consultando tu pedido…
        </p>
      </Banner>
    );
  }

  if (state.kind === "error") {
    return (
      <Banner tone="warning" onDismiss={dismiss} icon={<CircleAlert size={20} aria-hidden="true" />}>
        <p className="font-semibold">{state.message}</p>
        <button type="button" onClick={checkAgain} className={cn("mt-1 inline-flex min-h-11 items-center gap-1.5 font-semibold underline underline-offset-4", FOCUS)}>
          <RotateCw size={16} aria-hidden="true" /> Volver a consultar
        </button>
      </Banner>
    );
  }

  const { order, waiting } = state;
  const where = order.tableNumber != null ? ` para la mesa ${order.tableNumber}` : "";
  const total = formatMenuPrice(order.total);

  switch (order.status) {
    case "PENDING":
    case "CONFIRMED":
      return (
        <Banner tone="success" onDismiss={dismiss} icon={<CircleCheck size={20} aria-hidden="true" />}>
          <p className="font-bold">¡Listo! Pagaste tu pedido{where}.</p>
          <p>
            {order.status === "CONFIRMED" ? "El local ya lo recibió." : "El local lo va a confirmar en unos instantes."} Total: {total}.
          </p>
        </Banner>
      );
    case "PENDING_PAYMENT":
      return waiting ? (
        <Banner tone="neutral" onDismiss={dismiss} icon={<Spinner />}>
          <p className="font-semibold">Esperando la confirmación de Mercado Pago…</p>
          <p>Si ya pagaste, en unos segundos lo vas a ver confirmado acá.</p>
        </Banner>
      ) : (
        <Banner tone="warning" onDismiss={dismiss} icon={<Clock size={20} aria-hidden="true" />}>
          <p className="font-semibold">Todavía no recibimos la confirmación del pago.</p>
          <p>
            Si pagaste, puede tardar unos minutos más. Si no terminaste de pagar, tu pedido sigue en el{" "}
            <Link href={`${menuHref}/carrito`} className={cn("font-semibold underline underline-offset-4", FOCUS)}>
              carrito
            </Link>
            .
          </p>
          <button type="button" onClick={checkAgain} className={cn("mt-1 inline-flex min-h-11 items-center gap-1.5 font-semibold underline underline-offset-4", FOCUS)}>
            <RotateCw size={16} aria-hidden="true" /> Volver a consultar
          </button>
        </Banner>
      );
    case "EXPIRED":
      return (
        <Banner tone="warning" onDismiss={dismiss} icon={<Clock size={20} aria-hidden="true" />}>
          <p className="font-semibold">El tiempo para pagar este pedido venció.</p>
          <p>No se te cobró nada. Si todavía lo querés, volvé a pedirlo desde el carrito.</p>
        </Banner>
      );
    case "REFUNDED":
      return (
        <Banner tone="neutral" onDismiss={dismiss} icon={<CircleAlert size={20} aria-hidden="true" />}>
          <p className="font-semibold">Este pedido fue reintegrado.</p>
          <p>El pago de {total} se devolvió a través de Mercado Pago.</p>
        </Banner>
      );
  }
}

const TONES = {
  neutral: "bg-card border border-border",
  success: "bg-emerald-500/15 border border-emerald-600/40",
  warning: "bg-amber-500/15 border border-amber-600/40",
} as const;

function Banner({ tone, icon, onDismiss, children }: { tone: keyof typeof TONES; icon?: React.ReactNode; onDismiss: () => void; children: React.ReactNode }) {
  return (
    <section aria-label="Estado de tu pedido" className={cn("mx-5 mb-3 flex items-start gap-2.5 rounded-[18px] px-4 py-3 text-[14px] leading-normal", TONES[tone])}>
      {icon && <span className="mt-0.5 shrink-0">{icon}</span>}
      <div role="status" className="flex min-w-0 flex-1 flex-col gap-0.5">
        {children}
      </div>
      <button type="button" onClick={onDismiss} aria-label="Cerrar aviso" className={cn("-my-1.5 -mr-2 grid size-11 shrink-0 place-items-center rounded-full hover:bg-foreground/10", FOCUS)}>
        <X size={18} aria-hidden="true" />
      </button>
    </section>
  );
}
