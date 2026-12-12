import { z } from "zod";
import { ORDER_LIMITS } from "@/lib/types/order";

const id = z.uuid("No pudimos identificar un producto del pedido.");

/** What a server action accepts as an order: ids and quantities only, never prices. */
export const createOrderSchema = z.object({
  storefrontId: z.uuid("No pudimos identificar el local."),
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
