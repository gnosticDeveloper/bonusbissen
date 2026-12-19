"use client";

import { useDeferredValue, useEffect, useId, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Armchair, Clock, Search, ShoppingBag, UtensilsCrossed, X } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { useModal } from "@/components/modal";
import { OpenStatusBadge } from "@/components/open-status-badge";
import { useCart } from "@/lib/cart/store";
import { formatMenuPrice } from "@/lib/helpers/menu";
import { cartCount, cartTotal, filterMenu, groupRuleLabel } from "@/lib/helpers/menu-order";
import { cn } from "@/lib/helpers/utils";
import type { Menu, MenuCategory, MenuItem } from "@/lib/types/menu";
import { ItemSheet } from "./item-sheet";
import { OrderReturn } from "./order-return";
import type { MenuStorefront } from "./types";
import { useOrderingClosed } from "./use-ordering-closed";

const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground/70";

export function MenuView({
  menu,
  storefront,
  scannedTable,
  returnedOrderId,
}: {
  menu: Menu;
  storefront: MenuStorefront;
  /** `?table=N` from a table QR, already range-checked. */
  scannedTable: number | null;
  /** `?order=<id>`: the customer is back from Mercado Pago. */
  returnedOrderId: string | null;
}) {
  const router = useRouter();
  const { hydrated, tableNumber, setTable } = useCart(storefront.id);

  // Remember the scanned table with this storefront's cart (after the saved cart is read, or reading
  // it would overwrite the table), then drop it from the address so a shared link doesn't carry it.
  useEffect(() => {
    if (!hydrated || scannedTable === null) return;
    setTable(scannedTable);
    const href = returnedOrderId ? `/s/${storefront.id}/menu?order=${returnedOrderId}` : `/s/${storefront.id}/menu`;
    router.replace(href, { scroll: false });
  }, [hydrated, scannedTable, setTable, router, storefront.id, returnedOrderId]);

  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const visible = filterMenu(menu, deferredQuery);
  const searching = deferredQuery.trim().length > 0;
  const { closed, label: closedLabel } = useOrderingClosed(storefront.openStatus);
  const { open } = useModal();
  const searchId = useId();

  const openItem = (item: MenuItem) => {
    open(<ItemSheet item={item} storefrontId={storefront.id} brandColor={storefront.color} />, { variant: "sheet" });
  };

  const empty = menu.sections.length === 0;

  return (
    <>
      <header className="flex flex-col items-center gap-2 px-5 pt-7 pb-4 text-center">
        {storefront.logoUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={storefront.logoUrl} alt="" className="size-14 rounded-2xl border border-border bg-card object-cover" />
        )}
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.08em] text-foreground/75">{storefront.orgName}</p>
          <h1 className="text-[28px] font-semibold leading-tight tracking-[-1px] text-balance">{storefront.name}</h1>
        </div>
        <OpenStatusBadge status={storefront.openStatus} size="md" />
        {tableNumber !== null && (
          <p className="inline-flex items-center gap-1.5 rounded-full bg-brand/15 px-3 py-1 text-[13px] font-semibold">
            <Armchair size={15} aria-hidden="true" />
            Pedís para la mesa {tableNumber}
          </p>
        )}
      </header>

      {returnedOrderId && <OrderReturn key={returnedOrderId} orderId={returnedOrderId} storefrontId={storefront.id} />}

      {closed && (
        <p role="status" className="mx-5 mb-3 flex items-start gap-2.5 rounded-[18px] bg-brand/15 px-4 py-3 text-[14px] leading-normal">
          <Clock size={18} className="mt-0.5 shrink-0 text-brand-ink" aria-hidden="true" />
          <span>
            <strong className="font-bold">{closedLabel}.</strong> Podés ver el menú y armar tu pedido, pero vas a poder pagarlo cuando el local esté abierto.
          </span>
        </p>
      )}

      {!empty && (
        <div className="sticky top-0 z-20 flex flex-col gap-2.5 bg-background/95 px-5 pt-2 pb-3 backdrop-blur-sm">
          <div className="relative">
            <label htmlFor={searchId} className="sr-only">
              Buscar en el menú
            </label>
            <Search size={18} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-foreground/70" aria-hidden="true" />
            <input
              id={searchId}
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Buscá en el menú…"
              autoComplete="off"
              enterKeyHint="search"
              className="h-12 w-full rounded-[15px] border border-border bg-card pr-11 pl-10.5 text-[15px] placeholder:text-foreground/70 focus-visible:border-brand focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-brand/30 [&::-webkit-search-cancel-button]:hidden"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Borrar búsqueda"
                className={cn("absolute top-1/2 right-1 grid size-10 -translate-y-1/2 place-items-center rounded-full text-foreground/70 hover:bg-foreground/10", FOCUS)}
              >
                <X size={18} aria-hidden="true" />
              </button>
            )}
          </div>

          {!searching && menu.sections.length > 1 && (
            <nav aria-label="Secciones del menú" className="-mx-5 flex gap-2 overflow-x-auto px-5 [scrollbar-width:none]">
              {menu.sections.map((section) => (
                <a
                  key={section.id}
                  href={`#section-${section.id}`}
                  className={cn(
                    "inline-flex h-9 shrink-0 items-center rounded-full border border-border bg-card px-4 text-[14px] font-semibold text-foreground/85 transition-colors hover:bg-foreground/10",
                    FOCUS,
                  )}
                >
                  {section.name}
                </a>
              ))}
            </nav>
          )}
        </div>
      )}

      <main className="flex flex-col px-5 pt-2 pb-[calc(7rem+env(safe-area-inset-bottom))]">
        {empty ? (
          <EmptyState icon={UtensilsCrossed} title="Todavía no hay productos" description="Este local todavía no cargó su menú. Volvé a mirar más tarde." />
        ) : visible.sections.length === 0 ? (
          <EmptyState icon={Search} title="No encontramos nada" description={`No hay productos que coincidan con “${deferredQuery.trim()}”. Probá con otra palabra.`} />
        ) : (
          <>
            <p className="sr-only" role="status">
              {searching ? `${visible.sections.reduce((n, s) => n + s.categories.reduce((m, c) => m + c.items.length, 0), 0)} resultados` : ""}
            </p>
            {visible.sections.map((section) => (
              <section key={section.id} id={`section-${section.id}`} aria-labelledby={`section-title-${section.id}`} className="scroll-mt-32 pt-4">
                {/* A single-section menu doesn't need its name on screen; screen readers still get it. */}
                <h2 id={`section-title-${section.id}`} className={menu.sections.length > 1 ? "mb-3 text-[21px] tracking-[-0.8px]" : "sr-only"}>
                  {section.name}
                </h2>
                <div className="flex flex-col gap-6">
                  {section.categories.map((category) => (
                    <CategoryBlock key={category.id} category={category} onOpen={openItem} />
                  ))}
                </div>
              </section>
            ))}
          </>
        )}
      </main>

      <CartBar storefrontId={storefront.id} />
    </>
  );
}

function CategoryBlock({ category, onOpen }: { category: MenuCategory; onOpen: (item: MenuItem) => void }) {
  return (
    <section aria-labelledby={`category-${category.id}`}>
      <h3
        id={`category-${category.id}`}
        className="mb-2 rounded-[18px] bg-brand px-5 py-3.5 text-[22px] font-extrabold uppercase italic leading-tight tracking-[0.02em] text-brand-contrast shadow-sm"
      >
        {category.name}
      </h3>
      <ul className="flex flex-col">
        {category.items.map((item) => (
          <li key={item.id}>
            <ItemRow item={item} onOpen={onOpen} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function ItemRow({ item, onOpen }: { item: MenuItem; onOpen: (item: MenuItem) => void }) {
  const options = item.optionGroups.map((group) => `${group.name} (${groupRuleLabel(group).toLowerCase()})`).join(" · ");
  return (
    <button
      type="button"
      onClick={() => onOpen(item)}
      aria-haspopup="dialog"
      className={cn("flex w-full items-start gap-3.5 rounded-2xl px-1 py-3 text-left transition-colors hover:bg-foreground/5", FOCUS)}
    >
      <span className="mt-0.5 inline-flex h-11 min-w-14 shrink-0 items-center justify-center rounded-xl bg-foreground px-2.5 text-[14px] font-bold text-background tabular-nums shadow-sm">
        {formatMenuPrice(item.price)}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-[17px] font-bold italic leading-snug">{item.name}</span>
        {item.description && <span className="line-clamp-2 text-[13px] leading-[1.45] text-foreground/75 italic">{item.description}</span>}
        {options && <span className="mt-0.5 line-clamp-1 text-[12px] text-foreground/70">{options}</span>}
      </span>
    </button>
  );
}

function CartBar({ storefrontId }: { storefrontId: string }) {
  const { hydrated, lines } = useCart(storefrontId);
  const count = cartCount(lines);
  if (!hydrated || count === 0) return null;

  return (
    <div className="fixed inset-x-0 bottom-0 z-30 px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
      <Link
        href={`/s/${storefrontId}/menu/carrito`}
        className={cn(
          "mx-auto flex h-15 max-w-99.5 items-center gap-3 rounded-2xl bg-brand px-4 text-brand-contrast shadow-[0_14px_40px_rgba(25,24,23,0.25)] transition-opacity hover:opacity-95",
          FOCUS,
        )}
      >
        <span className="relative grid size-9 place-items-center rounded-full bg-black/15">
          <ShoppingBag size={19} aria-hidden="true" />
          <span className="absolute -top-1 -right-1 grid min-w-5 place-items-center rounded-full bg-foreground px-1 text-[11px] font-bold text-background tabular-nums">{count}</span>
        </span>
        <span className="flex-1 text-[16px] font-bold">Ver pedido</span>
        <span className="text-[16px] font-bold tabular-nums">{formatMenuPrice(cartTotal(lines))}</span>
        <span className="sr-only">, {count === 1 ? "1 producto" : `${count} productos`}</span>
      </Link>
    </div>
  );
}
