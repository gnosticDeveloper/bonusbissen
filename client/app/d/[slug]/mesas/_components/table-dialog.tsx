"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import { TriangleAlert } from "lucide-react";
import { Spinner } from "@/components/spinner";
import { cn } from "@/lib/helpers/utils";
import { TABLE_LIMITS, type StorefrontTable } from "@/lib/types/table";
import { tableSchema, type TableInput } from "@/schemas/table";
import { MenuDialog } from "@/app/d/[slug]/menu/_components/menu-dialog";
import { FormAlert, HelpTip, InlineError, fieldClass, menuButton } from "@/app/d/[slug]/menu/_components/menu-ui";
import { createTable, updateTable } from "../actions";

type Props = {
  open: boolean;
  /** `null` creates a new one. */
  table: StorefrontTable | null;
  /** Every table of the storefront, to catch a repeated number before asking the backend. */
  tables: StorefrontTable[];
  onClose: () => void;
  onSaved: (table: StorefrontTable, created: boolean) => void;
};

/** A fresh form each time the dialog opens, so it starts from the table being edited. */
export function TableDialog(props: Props) {
  const [state, setState] = useState({ open: props.open, key: 0 });
  if (state.open !== props.open) setState({ open: props.open, key: props.open ? state.key + 1 : state.key });
  return <TableForm key={state.key} {...props} />;
}

/** The lowest free number above the current highest, for a new table. */
function suggestedNumber(tables: StorefrontTable[]): string {
  const next = tables.reduce((max, table) => Math.max(max, table.number), 0) + 1;
  return next <= TABLE_LIMITS.maxNumber ? String(next) : "";
}

type Field = keyof TableInput;

function TableForm({ open, table, tables, onClose, onSaved }: Props) {
  const ids = { form: useId(), number: useId(), name: useId(), note: useId(), noteCount: useId(), numberWarning: useId() };
  const errorId = (field: Field) => `${ids.form}-${field}-error`;
  const [values, setValues] = useState({
    number: table ? String(table.number) : suggestedNumber(tables),
    name: table?.name ?? "",
    staffNote: table?.staffNote ?? "",
  });
  const [touched, setTouched] = useState<Partial<Record<Field, boolean>>>({});
  const [saving, setSaving] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const inFlight = useRef(false);

  const input: TableInput = { name: values.name, number: values.number.trim() === "" ? Number.NaN : Number(values.number), staffNote: values.staffNote };
  const parsed = tableSchema.safeParse(input);
  const problems: Partial<Record<Field, string>> = {};
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const field = issue.path[0] as Field;
      problems[field] ??= field === "number" && values.number.trim() === "" ? "Ingresá un número de mesa." : issue.message;
    }
  }
  const duplicate = parsed.success && tables.some((other) => other.number === parsed.data.number && other.id !== table?.id);
  if (duplicate) problems.number = `Ya existe una mesa con el número ${input.number}.`;
  const shown = (field: Field) => (touched[field] ? problems[field] : undefined);

  const numberChanged = Boolean(table && parsed.success && parsed.data.number !== table.number);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setTouched({ number: true, name: true, staffNote: true });
    if (!parsed.success || duplicate || inFlight.current) return;

    const data = parsed.data;
    let changes: Partial<TableInput> | null = null;
    if (table) {
      changes = {};
      if (data.name !== table.name) changes.name = data.name;
      if (data.number !== table.number) changes.number = data.number;
      if (data.staffNote !== (table.staffNote ?? "")) changes.staffNote = data.staffNote;
      if (Object.keys(changes).length === 0) {
        onClose();
        return;
      }
    }

    inFlight.current = true;
    setSaving(true);
    setServerError(null);
    try {
      const result = table && changes ? await updateTable(table.id, changes) : await createTable(data);
      if (result.ok) onSaved(result.data, !table);
      else setServerError(result.error);
    } catch {
      // Without a response the table may still have been saved: reloading shows the real list.
      setServerError("No recibimos respuesta. Recargá la página para ver si se guardó antes de volver a intentar.");
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  }

  const describedBy = (...items: (string | false | undefined)[]) => items.filter(Boolean).join(" ") || undefined;

  return (
    <MenuDialog
      open={open}
      onClose={onClose}
      busy={saving}
      size="sm"
      title={table ? `Editar mesa ${table.number}` : "Nueva mesa"}
      description={table ? "Cambiá el número, el nombre o la nota de esta mesa." : "Cada mesa tiene su número y su propio código QR."}
      footer={
        <div className="flex justify-end gap-2.5">
          <button type="button" className={menuButton.outline} onClick={onClose} disabled={saving}>
            Cancelar
          </button>
          <button type="submit" form={ids.form} className={menuButton.primary} disabled={saving} aria-disabled={saving}>
            {saving && <Spinner />}
            {saving ? "Guardando…" : table ? "Guardar cambios" : "Crear mesa"}
          </button>
        </div>
      }
    >
      <form id={ids.form} onSubmit={submit} noValidate className="grid gap-4">
        <div className="grid gap-4 sm:grid-cols-[8rem_1fr]">
          <div>
            <div className="mb-1.5 flex items-center">
              <label htmlFor={ids.number} className="text-[15px] font-semibold">
                Número
              </label>
              <HelpTip label="Ayuda: número de mesa" className="-my-3">
                Es lo que lleva el código QR y lo que aparece en cada pedido. No se puede repetir en este local. Va de {TABLE_LIMITS.minNumber} a{" "}
                {TABLE_LIMITS.maxNumber}.
              </HelpTip>
            </div>
            <input
              id={ids.number}
              className={cn(fieldClass, "tabular-nums")}
              type="number"
              inputMode="numeric"
              min={TABLE_LIMITS.minNumber}
              max={TABLE_LIMITS.maxNumber}
              step={1}
              value={values.number}
              onChange={(event) => setValues((current) => ({ ...current, number: event.target.value }))}
              onBlur={() => setTouched((current) => ({ ...current, number: true }))}
              aria-invalid={Boolean(shown("number"))}
              aria-describedby={describedBy(shown("number") && errorId("number"), numberChanged && ids.numberWarning)}
              autoFocus={!table}
              disabled={saving}
            />
            <InlineError id={errorId("number")} message={shown("number")} />
          </div>
          <div>
            <div className="mb-1.5 flex items-center">
              <label htmlFor={ids.name} className="text-[15px] font-semibold">
                Nombre
              </label>
              <HelpTip label="Ayuda: nombre de la mesa" className="-my-3">
                Un nombre para que tu equipo la ubique rápido, por ejemplo «Terraza 2» o «Ventana». Los clientes no lo ven.
              </HelpTip>
            </div>
            <input
              id={ids.name}
              className={fieldClass}
              value={values.name}
              onChange={(event) => setValues((current) => ({ ...current, name: event.target.value }))}
              onBlur={() => setTouched((current) => ({ ...current, name: true }))}
              placeholder="Ej: Terraza 2"
              maxLength={TABLE_LIMITS.name + 20}
              aria-invalid={Boolean(shown("name"))}
              aria-describedby={shown("name") ? errorId("name") : undefined}
              autoFocus={Boolean(table)}
              disabled={saving}
            />
            <InlineError id={errorId("name")} message={shown("name")} />
          </div>
        </div>

        {numberChanged && (
          <p id={ids.numberWarning} className="flex gap-2.5 rounded-lg border border-amber-500/50 bg-amber-500/10 px-3 py-2.5 text-sm leading-relaxed">
            <TriangleAlert className="mt-0.5 size-4 shrink-0 text-amber-700 dark:text-amber-300" aria-hidden="true" />
            <span>
              Si cambiás el número, el QR impreso de esta mesa deja de corresponder: descargalo e imprimilo de nuevo. Los pedidos ya hechos conservan el
              número {table?.number}.
            </span>
          </p>
        )}

        <div>
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <div className="flex items-center">
              <label htmlFor={ids.note} className="text-[15px] font-semibold">
                Nota para el equipo <span className="font-normal text-foreground/70">(opcional)</span>
              </label>
              <HelpTip label="Ayuda: nota para el equipo" className="-my-3">
                Solo la ve tu equipo, nunca los clientes. Sirve para indicaciones como «al fondo, junto a la ventana» o «mesa para 6».
              </HelpTip>
            </div>
            <span id={ids.noteCount} className={cn("text-xs tabular-nums text-foreground/65", values.staffNote.trim().length > TABLE_LIMITS.staffNote && "font-semibold text-red-700 dark:text-red-300")}>
              {values.staffNote.trim().length}/{TABLE_LIMITS.staffNote}
            </span>
          </div>
          <textarea
            id={ids.note}
            className={cn(fieldClass, "h-auto min-h-24 resize-y py-2.5")}
            value={values.staffNote}
            onChange={(event) => setValues((current) => ({ ...current, staffNote: event.target.value }))}
            onBlur={() => setTouched((current) => ({ ...current, staffNote: true }))}
            placeholder="Ej: al fondo, junto a la ventana"
            rows={3}
            aria-invalid={Boolean(shown("staffNote"))}
            aria-describedby={describedBy(ids.noteCount, shown("staffNote") && errorId("staffNote"))}
            disabled={saving}
          />
          <InlineError id={errorId("staffNote")} message={shown("staffNote")} />
          {table?.staffNote && values.staffNote.trim() === "" && <p className="mt-1.5 text-sm text-foreground/70">Al guardar, la nota se borra.</p>}
        </div>

        <FormAlert message={serverError} />
      </form>
    </MenuDialog>
  );
}
