import { z } from "zod";
import { TABLE_LIMITS } from "@/lib/types/table";

export const tableIdSchema = z.uuid("No pudimos identificar la mesa.");

export const tableSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Escribí el nombre de la mesa.")
    .max(TABLE_LIMITS.name, `El nombre puede tener hasta ${TABLE_LIMITS.name} caracteres.`),
  number: z
    .number("Ingresá un número de mesa.")
    .int("El número de mesa tiene que ser entero.")
    .min(TABLE_LIMITS.minNumber, `El número tiene que estar entre ${TABLE_LIMITS.minNumber} y ${TABLE_LIMITS.maxNumber}.`)
    .max(TABLE_LIMITS.maxNumber, `El número tiene que estar entre ${TABLE_LIMITS.minNumber} y ${TABLE_LIMITS.maxNumber}.`),
  staffNote: z
    .string()
    .trim()
    .max(TABLE_LIMITS.staffNote, `La nota puede tener hasta ${TABLE_LIMITS.staffNote} caracteres.`),
});

export type TableInput = z.input<typeof tableSchema>;
