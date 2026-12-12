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
  add: (storefrontId: string, line: CartLine) => void;
  setQuantity: (storefrontId: string, key: string, quantity: number) => void;
  remove: (storefrontId: string, key: string) => void;
  replace: (storefrontId: string, lines: CartLine[]) => void;
  clear: (storefrontId: string) => void;
};

const EMPTY: CartLine[] = [];

const useCartStore = create<CartStore>()(
  persist(
    (set) => ({
      carts: {},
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
      clear: (storefrontId) =>
        set((state) => {
          const carts = { ...state.carts };
          delete carts[storefrontId];
          return { carts };
        }),
    }),
    {
      name: "bb-menu-cart",
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({ carts: state.carts }),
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
    }),
    [storefrontId, add, setQuantity, remove, replace, clear],
  );

  return { hydrated, lines, ...actions };
}
