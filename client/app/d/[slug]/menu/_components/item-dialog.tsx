"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import { Minus, Plus, Trash2, X } from "lucide-react";
import type { MenuItem, MenuSection } from "@/lib/types/menu";
import {
  draftToInput,
  emptyGroup,
  emptyOption,
  itemToDraft,
  plural,
  selectionRule,
  validateItemDraft,
  type GroupDraft,
  type GroupErrors,
  type ItemDraft,
} from "@/lib/helpers/menu";
import { MENU_LIMITS } from "@/schemas/menu";
import { cn } from "@/lib/helpers/utils";
import { Spinner } from "@/components/spinner";
import { createItem, updateItem } from "../actions";
import { MenuDialog } from "./menu-dialog";
import { AvailabilityLabel, FormAlert, HelpTip, InlineError, availabilityClass, fieldClass, menuButton } from "./menu-ui";

type ItemDialogProps = {
  open: boolean;
  /** `null` creates a new item. */
  item: MenuItem | null;
  categoryId: string;
  sections: MenuSection[];
  onClose: () => void;
  onSaved: (item: MenuItem, categoryId: string, created: boolean) => void;
  onDelete: (item: MenuItem) => void;
};

export function ItemDialog(props: ItemDialogProps) {
  // A fresh form every time it opens, seeded from the item being edited.
  const [state, setState] = useState({ open: props.open, key: 0 });
  if (state.open !== props.open) setState({ open: props.open, key: props.open ? state.key + 1 : state.key });
  return <ItemForm key={state.key} {...props} />;
}

function ItemForm({ open, item, categoryId, sections, onClose, onSaved, onDelete }: ItemDialogProps) {
  const formId = useId();
  const ids = { name: useId(), category: useId(), price: useId(), description: useId(), available: useId() };
  const formRef = useRef<HTMLFormElement>(null);
  const inFlight = useRef(false);
  const [draft, setDraft] = useState<ItemDraft>(() => itemToDraft(item, categoryId));
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const editing = Boolean(item);

  const { errors, valid } = validateItemDraft(draft);
  const show = submitted ? errors : { byGroup: {} as Record<string, GroupErrors> };

  const update = (patch: Partial<ItemDraft>) => setDraft((current) => ({ ...current, ...patch }));
  const updateGroup = (key: string, change: (group: GroupDraft) => GroupDraft) =>
    setDraft((current) => ({ ...current, groups: current.groups.map((group) => (group.key === key ? change(group) : group)) }));

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    if (!valid) {
      // Take the user to the first field that needs fixing.
      requestAnimationFrame(() => formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return;
    }
    if (inFlight.current) return;
    inFlight.current = true;
    setSaving(true);
    setServerError(null);
    try {
      // One request: the backend saves the item and all its option groups in a single transaction,
      // so a failure leaves nothing half-saved and the form keeps everything to retry.
      const input = draftToInput(draft);
      const result = item ? await updateItem(item.id, input) : await createItem(draft.categoryId, input);
      if (result.ok) onSaved(result.data, draft.categoryId, !item);
      else setServerError(`No se guardó ningún cambio. ${result.error}`);
    } catch {
      setServerError("No sabemos si se guardó: se cortó la conexión. Cerrá y revisá la lista antes de volver a intentar.");
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  }

  const fieldLabel = "mb-1.5 block text-[15px] font-semibold";

  return (
    <MenuDialog
      open={open}
      onClose={onClose}
      busy={saving}
      size="lg"
      title={item ? `Editar “${item.name}”` : "Nuevo plato"}
      // From lg up the body doesn't scroll: each column does, so a long options list leaves the dish form in place.
      bodyClassName="flex flex-col p-0 lg:overflow-hidden"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div>
            {item && (
              <button type="button" className={menuButton.danger} onClick={() => onDelete(item)} disabled={saving}>
                <Trash2 className="size-4" aria-hidden="true" />
                Eliminar plato
              </button>
            )}
          </div>
          <div className="flex gap-2.5">
            <button type="button" className={menuButton.outline} onClick={onClose} disabled={saving}>
              Cancelar
            </button>
            <button type="submit" form={formId} className={menuButton.primary} disabled={saving}>
              {saving && <Spinner />}
              {saving ? "Guardando…" : editing ? "Guardar cambios" : "Crear plato"}
            </button>
          </div>
        </div>
      }
    >
      <form ref={formRef} id={formId} onSubmit={submit} noValidate className="grid lg:min-h-0 lg:flex-1 lg:grid-cols-[1fr_1.25fr] lg:grid-rows-[minmax(0,1fr)]">
        {/* Left: the dish itself */}
        <div className="grid content-start gap-4 border-border px-5 py-4 lg:overflow-y-auto lg:border-r">
          <div>
            <label htmlFor={ids.name} className={fieldLabel}>
              Nombre del plato
            </label>
            <input
              id={ids.name}
              className={fieldClass}
              value={draft.name}
              onChange={(event) => update({ name: event.target.value })}
              placeholder="Ej: Napolitana"
              aria-invalid={Boolean(show.name)}
              aria-describedby={show.name ? `${ids.name}-error` : undefined}
              disabled={saving}
              autoFocus
            />
            <InlineError id={`${ids.name}-error`} message={show.name} />
          </div>

          <div>
            <div className="mb-1.5 flex items-center">
              <label htmlFor={ids.category} className="text-[15px] font-semibold">
                Categoría
              </label>
              {editing && (
                <HelpTip label="Ayuda: cambiar de categoría" className="-my-3">
                  Un plato que ya existe no se puede pasar a otra categoría. Si lo necesitás en otra, crealo de nuevo ahí.
                </HelpTip>
              )}
            </div>
            <select
              id={ids.category}
              className={cn(fieldClass, "appearance-auto")}
              value={draft.categoryId}
              onChange={(event) => update({ categoryId: event.target.value })}
              disabled={saving || editing}
              aria-invalid={Boolean(show.category)}
              aria-describedby={show.category ? `${ids.category}-error` : undefined}
            >
              {sections.map((section) => (
                <optgroup key={section.id} label={section.name}>
                  {section.categories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
            <InlineError id={`${ids.category}-error`} message={show.category} />
          </div>

          <div>
            <div className="mb-1.5 flex items-center">
              <label htmlFor={ids.price} className="text-[15px] font-semibold">
                Precio base
              </label>
              <HelpTip label="Ayuda: precio base" className="-my-3">
                Es el precio sin extras. Las opciones que elija el cliente pueden sumarle.
              </HelpTip>
            </div>
            <div className="relative w-48">
              <span aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-foreground/60">
                $
              </span>
              <input
                id={ids.price}
                className={cn(fieldClass, "pl-7 tabular-nums")}
                inputMode="decimal"
                value={draft.price}
                onChange={(event) => update({ price: event.target.value })}
                placeholder="0"
                aria-invalid={Boolean(show.price)}
                aria-describedby={show.price ? `${ids.price}-error` : undefined}
                disabled={saving}
              />
            </div>
            <InlineError id={`${ids.price}-error`} message={show.price} />
          </div>

          <div>
            <label htmlFor={ids.description} className={fieldLabel}>
              Descripción <span className="font-normal text-foreground/60">(opcional)</span>
            </label>
            <textarea
              id={ids.description}
              className={cn(fieldClass, "h-28 resize-none py-2.5 leading-relaxed")}
              value={draft.description}
              onChange={(event) => update({ description: event.target.value })}
              placeholder="Ej: Muzzarella, tomate en rodajas y ajo"
              aria-invalid={Boolean(show.description)}
              aria-describedby={show.description ? `${ids.description}-error` : undefined}
              disabled={saving}
            />
            <InlineError id={`${ids.description}-error`} message={show.description} />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center">
              <span id={ids.available} className="text-[15px] font-semibold">
                Disponibilidad
              </span>
              <HelpTip label="Ayuda: disponibilidad" side="top" className="-my-3">
                Si lo marcás como no disponible, deja de aparecer en el menú de tus clientes hasta que lo vuelvas a activar.
              </HelpTip>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={draft.available}
              aria-labelledby={ids.available}
              onClick={() => update({ available: !draft.available })}
              disabled={saving}
              className={cn(
                "inline-flex h-11 items-center gap-2 rounded-full border px-4 text-[15px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary motion-reduce:transition-none",
                availabilityClass(draft.available),
              )}
            >
              <AvailabilityLabel available={draft.available} />
            </button>
          </div>
        </div>

        {/* Right: what the customer can choose */}
        <div className="grid content-start gap-3 border-t border-border bg-background/50 px-5 py-4 lg:overflow-y-auto lg:overscroll-contain lg:border-t-0">
          <div className="flex items-center">
            <h3 className="text-lg font-bold">Opciones para el cliente</h3>
            <HelpTip label="Ayuda: opciones para el cliente" className="-my-3">
              Sirven para que el cliente personalice el plato: tamaño, punto de cocción, extras. Cada opción puede sumar al precio.
            </HelpTip>
          </div>

          {draft.groups.length === 0 && (
            <p className="rounded-xl border border-dashed border-border px-4 py-5 text-[15px] leading-relaxed text-foreground/75">
              Este plato no tiene opciones: el cliente lo pide tal cual. Agregá un grupo si quiere elegir algo, como el tamaño.
            </p>
          )}

          {draft.groups.map((group, index) => (
            <GroupEditor
              key={group.key}
              group={group}
              index={index}
              errors={show.byGroup[group.key]}
              disabled={saving}
              onChange={(change) => updateGroup(group.key, change)}
              onRemove={() => update({ groups: draft.groups.filter((candidate) => candidate.key !== group.key) })}
            />
          ))}

          <button
            type="button"
            className={cn(menuButton.outline, "w-full border-dashed")}
            onClick={() => update({ groups: [...draft.groups, emptyGroup()] })}
            disabled={saving || draft.groups.length >= MENU_LIMITS.groupsPerItem}
          >
            <Plus className="size-4" aria-hidden="true" />
            Agregar grupo de opciones
          </button>
          <InlineError message={show.groups} />
        </div>
      </form>
      <div className={cn("shrink-0 px-5", (serverError || (submitted && !valid)) && "grid gap-2 border-t border-border py-3")}>
        {submitted && !valid && (
          <p role="alert" className="text-sm font-medium text-red-700 dark:text-red-300">
            Revisá los campos marcados antes de guardar.
          </p>
        )}
        <FormAlert message={serverError} />
      </div>
    </MenuDialog>
  );
}

function GroupEditor({
  group,
  index,
  errors,
  disabled,
  onChange,
  onRemove,
}: {
  group: GroupDraft;
  index: number;
  errors?: GroupErrors;
  disabled: boolean;
  onChange: (change: (group: GroupDraft) => GroupDraft) => void;
  onRemove: () => void;
}) {
  const nameId = useId();
  const ruleId = useId();
  const countId = useId();
  const radioName = useId();
  const groupLabel = group.name.trim() || `Grupo ${index + 1}`;
  const required = group.min > 0;
  // The customer can't pick more options than there are, nor fewer than the required ones.
  const maxCeiling = Math.max(1, group.options.length);
  const maxFloor = Math.max(1, group.min);

  const setRequired = (value: boolean) =>
    onChange((current) => {
      const min = value ? Math.max(1, current.min) : 0;
      return { ...current, min, max: Math.max(current.max, min) };
    });
  const setMax = (max: number) => onChange((current) => ({ ...current, max }));
  const removeOption = (key: string) =>
    onChange((current) => {
      const options = current.options.filter((option) => option.key !== key);
      // Keep the rule possible: never more picks than options left.
      const max = Math.max(1, Math.min(current.max, options.length));
      return { ...current, options, max, min: Math.min(current.min, max) };
    });

  return (
    <fieldset className="grid gap-3 rounded-xl border border-border bg-card p-3.5" aria-label={`Grupo de opciones: ${groupLabel}`}>
      <div className="flex items-end gap-2">
        <div className="min-w-0 flex-1">
          <label htmlFor={nameId} className="mb-1 block text-sm font-semibold">
            Nombre del grupo
          </label>
          <input
            id={nameId}
            className={fieldClass}
            value={group.name}
            onChange={(event) => onChange((current) => ({ ...current, name: event.target.value }))}
            placeholder="Ej: Tamaño"
            aria-invalid={Boolean(errors?.name)}
            aria-describedby={errors?.name ? `${nameId}-error` : undefined}
            disabled={disabled}
          />
        </div>
        <button type="button" className={cn(menuButton.ghost, "text-foreground/80")} onClick={onRemove} disabled={disabled}>
          <Trash2 className="size-4" aria-hidden="true" />
          Quitar grupo
          <span className="sr-only">{groupLabel}</span>
        </button>
      </div>
      <InlineError id={`${nameId}-error`} message={errors?.name} />

      <div className="flex flex-wrap items-end gap-x-5 gap-y-3">
        <div role="radiogroup" aria-label={`¿Es obligatorio elegir en ${groupLabel}?`} className="inline-flex rounded-lg border border-border p-0.5">
          {[
            { value: true, label: "Obligatorio" },
            { value: false, label: "Opcional" },
          ].map((choice) => (
            <label
              key={choice.label}
              className={cn(
                "relative inline-flex h-10 cursor-pointer items-center rounded-md px-3.5 text-[15px] font-semibold transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-1 has-focus-visible:outline-primary motion-reduce:transition-none",
                required === choice.value ? "bg-primary text-primary-foreground" : "text-foreground/80 hover:bg-foreground/10",
              )}
            >
              <input
                type="radio"
                name={radioName}
                className="sr-only"
                checked={required === choice.value}
                onChange={() => setRequired(choice.value)}
                disabled={disabled}
              />
              {choice.label}
            </label>
          ))}
        </div>

        <div>
          <span id={countId} className="mb-1 block text-sm font-semibold">
            Cuántas puede elegir
          </span>
          <div role="group" aria-labelledby={countId} className="inline-flex items-center rounded-lg border border-border">
            <button
              type="button"
              className="grid size-10 place-items-center rounded-l-lg hover:bg-foreground/10 focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-40"
              onClick={() => setMax(Math.max(maxFloor, group.max - 1))}
              disabled={disabled || group.max <= maxFloor}
              aria-label={`Una opción menos en ${groupLabel}`}
            >
              <Minus className="size-4" aria-hidden="true" />
            </button>
            <output aria-live="polite" className="w-9 text-center text-base font-bold tabular-nums">
              {group.max}
            </output>
            <button
              type="button"
              className="grid size-10 place-items-center rounded-r-lg hover:bg-foreground/10 focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-40"
              onClick={() => setMax(Math.min(maxCeiling, group.max + 1))}
              disabled={disabled || group.max >= maxCeiling}
              aria-label={`Una opción más en ${groupLabel}`}
            >
              <Plus className="size-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      <p id={ruleId} className="text-[15px] font-medium text-foreground/85">
        {selectionRule(group.min, group.max)}
        {group.options.length > 0 && <span className="text-foreground/60"> · de {plural(group.options.length, "opción", "opciones")}</span>}
      </p>
      <InlineError message={errors?.rule} />

      <div className="grid gap-2">
        <div aria-hidden="true" className="grid grid-cols-[1fr_8.5rem_2.75rem] gap-2 text-[13px] font-semibold text-foreground/65">
          <span>Opción</span>
          <span>Suma al precio</span>
        </div>
        {group.options.map((option, optionIndex) => {
          const optionErrors = errors?.byOption[option.key];
          const optionLabel = option.name.trim() || `opción ${optionIndex + 1}`;
          const errorId = `${nameId}-${option.key}-error`;
          return (
            <div key={option.key}>
              <div className="grid grid-cols-[1fr_8.5rem_2.75rem] gap-2">
                <input
                  className={fieldClass}
                  aria-label={`Nombre de la opción ${optionIndex + 1} de ${groupLabel}`}
                  value={option.name}
                  onChange={(event) =>
                    onChange((current) => ({
                      ...current,
                      options: current.options.map((candidate) => (candidate.key === option.key ? { ...candidate, name: event.target.value } : candidate)),
                    }))
                  }
                  placeholder={optionIndex === 0 ? "Ej: Grande" : undefined}
                  aria-invalid={Boolean(optionErrors?.name)}
                  aria-describedby={optionErrors ? errorId : undefined}
                  disabled={disabled}
                />
                <div className="relative">
                  <span aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-foreground/60">
                    + $
                  </span>
                  <input
                    className={cn(fieldClass, "pl-9 tabular-nums")}
                    inputMode="decimal"
                    aria-label={`Precio extra de ${optionLabel}`}
                    value={option.price}
                    onChange={(event) =>
                      onChange((current) => ({
                        ...current,
                        options: current.options.map((candidate) => (candidate.key === option.key ? { ...candidate, price: event.target.value } : candidate)),
                      }))
                    }
                    placeholder="0"
                    aria-invalid={Boolean(optionErrors?.price)}
                    aria-describedby={optionErrors ? errorId : undefined}
                    disabled={disabled}
                  />
                </div>
                <button
                  type="button"
                  className={cn(menuButton.icon, "text-foreground/80")}
                  onClick={() => removeOption(option.key)}
                  disabled={disabled}
                  aria-label={`Quitar ${optionLabel}`}
                >
                  <X className="size-4" aria-hidden="true" />
                </button>
              </div>
              {optionErrors && (
                <p id={errorId} className="mt-1 text-sm font-medium text-red-700 dark:text-red-300">
                  {[optionErrors.name, optionErrors.price].filter(Boolean).join(" ")}
                </p>
              )}
            </div>
          );
        })}
        <InlineError message={errors?.options} />
        <button
          type="button"
          className={cn(menuButton.ghost, "justify-start text-foreground/85")}
          onClick={() => onChange((current) => ({ ...current, options: [...current.options, emptyOption()] }))}
          disabled={disabled || group.options.length >= MENU_LIMITS.optionsPerGroup}
        >
          <Plus className="size-4" aria-hidden="true" />
          Agregar opción
        </button>
      </div>
    </fieldset>
  );
}
