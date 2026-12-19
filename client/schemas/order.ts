import { z } from "zod";
import { ORDER_LIMITS } from "@/lib/types/order";

const id = z.uuid("No pudimos identificar un producto del pedido.");

export const tableNumberSchema = z
  .number()
  .int()
  .min(ORDER_LIMITS.minTable, "El número de mesa no es válido.")
  .max(ORDER_LIMITS.maxTable, "El número de mesa no es válido.");

/** What a server action accepts as an order: ids and quantities only, never prices. */
export const createOrderSchema = z.object({
  storefrontId: z.uuid("No pudimos identificar el local."),
  tableNumber: tableNumberSchema.optional(),
  lines: z
    .array(
      z.object({
        itemId: id,
        optionIds: z.array(id).max(1000),
        quantity: z.number().int().min(1, "Revisá las cantidades del pedido.").max(ORDER_LIMITS.maxQuantity, "Revisá las cantidades del pedido."),
        note: z.string().trim().max(ORDER_LIMITS.noteLength, `Cada nota puede tener hasta ${ORDER_LIMITS.noteLength} caracteres.`).optional(),
      }),
    )
    .min(1, "Tu pedido está vacío.")
    .max(ORDER_LIMITS.maxLines, "Tu pedido tiene demasiados productos distintos."),
});

/** One per checkout attempt; the backend accepts up to 80 characters and refuses a repeat with 409. */
export const idempotencyKeySchema = z.uuid("No pudimos preparar el pedido. Recargá la página y volvé a intentar.");

export const checkoutResponseSchema = z.object({
  orderId: z.uuid(),
  checkoutUrl: z.url({ protocol: /^https$/ }),
});

export const orderStatusResponseSchema = z.object({
  orderId: z.uuid(),
  storefrontId: z.uuid(),
  tableNumber: z.number().int().nullable(),
  status: z.enum(["PENDING_PAYMENT", "PENDING", "CONFIRMED", "EXPIRED", "REFUNDED"]),
  // BigDecimal: a JSON number, or a string if the serializer is ever set to write it as text.
  total: z.coerce.number(),
});

/**
 * `?table=` from a table QR: a whole number in range, written plainly ("12", not "12.0" or "1e1").
 * Anything else is ignored, as if the QR had no table.
 */
export function parseTableParam(raw: string | string[] | undefined | null): number | null {
  if (typeof raw !== "string" || !/^\d{1,3}$/.test(raw)) return null;
  const parsed = tableNumberSchema.safeParse(Number(raw));
  return parsed.success ? parsed.data : null;
}
