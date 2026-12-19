"use client";

import { useEffect, useMemo, useSyncExternalStore } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { addLine, clampQuantity, type CartLine } from "@/lib/helpers/menu-order";
import { ORDER_LIMITS } from "@/lib/types/order";

/**
 * The guest's cart, one per storefront, kept in localStorage so a refresh or a trip to the cart
 * page doesn't lose it. It holds ids and display copies only: nothing here is trusted. The
 * cart page re-checks it against the live menu, and the backend prices the order.
 */
type CartStore = {
  carts: Record<string, CartLine[]>;
  /** The table the customer scanned (`?table=N`), per storefront, and when. */
  tables: Record<string, { number: number; savedAt: number }>;
  /** The order the last checkout opened, per storefront: only its payment may empty the cart. */
  checkouts: Record<string, string>;
  add: (storefrontId: string, line: CartLine) => void;
  setQuantity: (storefrontId: string, key: string, quantity: number) => void;
  remove: (storefrontId: string, key: string) => void;
  replace: (storefrontId: string, lines: CartLine[]) => void;
  clear: (storefrontId: string) => void;
  setTable: (storefrontId: string, number: number | null) => void;
  setCheckout: (storefrontId: string, orderId: string) => void;
};

const EMPTY: CartLine[] = [];

/**
 * A scanned table is forgotten after this long, so a QR scanned at dinner doesn't attach a
 * takeaway order days later to that table. Scanning the QR again starts it over.
 */
export const TABLE_TTL_MS = 6 * 60 * 60 * 1000;

const without = <T,>(record: Record<string, T>, key: string): Record<string, T> => {
  const next = { ...record };
  delete next[key];
  return next;
};

const useCartStore = create<CartStore>()(
  persist(
    (set) => ({
      carts: {},
      tables: {},
      checkouts: {},
      add: (storefrontId, line) =>
        set((state) => {
          const current = state.carts[storefrontId] ?? EMPTY;
          const next = addLine(current, line);
          if (next.length > ORDER_LIMITS.maxLines) return state;
          return { carts: { ...state.carts, [storefrontId]: next } };
        }),
      setQuantity: (storefrontId, key, quantity) =>
        set((state) => ({
          carts: {
            ...state.carts,
            [storefrontId]: (state.carts[storefrontId] ?? EMPTY).map((line) => (line.key === key ? { ...line, quantity: clampQuantity(quantity) } : line)),
          },
        })),
      remove: (storefrontId, key) =>
        set((state) => ({ carts: { ...state.carts, [storefrontId]: (state.carts[storefrontId] ?? EMPTY).filter((line) => line.key !== key) } })),
      replace: (storefrontId, lines) => set((state) => ({ carts: { ...state.carts, [storefrontId]: lines } })),
      // A paid (or abandoned) order ends the visit: the cart, its table and its checkout go together.
      clear: (storefrontId) =>
        set((state) => ({
          carts: without(state.carts, storefrontId),
          tables: without(state.tables, storefrontId),
          checkouts: without(state.checkouts, storefrontId),
        })),
      setTable: (storefrontId, number) =>
        set((state) => ({
          tables: number === null ? without(state.tables, storefrontId) : { ...state.tables, [storefrontId]: { number, savedAt: Date.now() } },
        })),
      setCheckout: (storefrontId, orderId) => set((state) => ({ checkouts: { ...state.checkouts, [storefrontId]: orderId } })),
    }),
    {
      name: "bb-menu-cart",
      // Version 1 saved only `carts`; the new fields start empty when missing (the default merge keeps them).
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({ carts: state.carts, tables: state.tables, checkouts: state.checkouts }),
      // A table scanned more than TABLE_TTL_MS ago is forgotten as the saved cart is read.
      merge: (persisted, current) => {
        const saved = (persisted ?? {}) as Partial<Pick<CartStore, "carts" | "tables" | "checkouts">>;
        const now = Date.now();
        const tables = Object.fromEntries(
          Object.entries(saved.tables ?? {}).filter(([, table]) => typeof table?.number === "number" && now - table.savedAt < TABLE_TTL_MS),
        );
        return { ...current, carts: saved.carts ?? current.carts, checkouts: saved.checkouts ?? current.checkouts, tables };
      },
      // Rehydrated after mount (useCart), so the server render and the first client render agree.
      skipHydration: true,
    },
  ),
);

function subscribeHydration(listener: () => void) {
  return useCartStore.persist.onFinishHydration(listener);
}

/** False until the saved cart has been read, so pages can avoid flashing "your cart is empty". */
function useCartHydrated(): boolean {
  useEffect(() => {
    if (!useCartStore.persist.hasHydrated()) void useCartStore.persist.rehydrate();
  }, []);
  return useSyncExternalStore(subscribeHydration, () => useCartStore.persist.hasHydrated(), () => false);
}

/** The cart of one storefront and the actions on it. */
export function useCart(storefrontId: string) {
  const hydrated = useCartHydrated();
  const lines = useCartStore((state) => state.carts[storefrontId] ?? EMPTY);
  const add = useCartStore((state) => state.add);
  const setQuantity = useCartStore((state) => state.setQuantity);
  const remove = useCartStore((state) => state.remove);
  const replace = useCartStore((state) => state.replace);
  const clear = useCartStore((state) => state.clear);
  const savedTable = useCartStore((state) => state.tables[storefrontId]);
  const checkoutOrderId = useCartStore((state) => state.checkouts[storefrontId] ?? null);
  const setTable = useCartStore((state) => state.setTable);
  const setCheckout = useCartStore((state) => state.setCheckout);
  // Expired tables are dropped when the saved cart is read (see `merge`).
  const tableNumber = savedTable?.number ?? null;

  // Stable per storefront, so callers can list them as effect dependencies.
  const actions = useMemo(
    () => ({
      /** False when the cart already has the maximum number of distinct lines. */
      add: (line: CartLine): boolean => {
        const current = useCartStore.getState().carts[storefrontId] ?? EMPTY;
        if (addLine(current, line).length > ORDER_LIMITS.maxLines) return false;
        add(storefrontId, line);
        return true;
      },
      setQuantity: (key: string, quantity: number) => setQuantity(storefrontId, key, quantity),
      remove: (key: string) => remove(storefrontId, key),
      replace: (next: CartLine[]) => replace(storefrontId, next),
      clear: () => clear(storefrontId),
      /** `null` forgets the table: the next order is takeaway. */
      setTable: (number: number | null) => setTable(storefrontId, number),
      setCheckout: (orderId: string) => setCheckout(storefrontId, orderId),
    }),
    [storefrontId, add, setQuantity, remove, replace, clear, setTable, setCheckout],
  );

  return { hydrated, lines, tableNumber, checkoutOrderId, ...actions };
}
