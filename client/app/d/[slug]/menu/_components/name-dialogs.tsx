"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import type { ActionResult } from "@/lib/api";
import type { MenuCategory, MenuSection } from "@/lib/types/menu";
import { MENU_LIMITS } from "@/schemas/menu";
import { cn } from "@/lib/helpers/utils";
import { Spinner } from "@/components/spinner";
import { createCategory, createSection, updateCategory, updateSection } from "../actions";
import { MenuDialog } from "./menu-dialog";
import { FormAlert, HelpTip, InlineError, fieldClass, menuButton } from "./menu-ui";

function nameProblem(value: string, max: number, empty: string): string | null {
  const name = value.trim();
  if (!name) return empty;
  if (name.length > max) return `Puede tener hasta ${max} caracteres (tiene ${name.length}).`;
  return null;
}

/** One in-flight save at a time: the ref blocks a second submit before React re-renders the disabled button. */
function useSave() {
  const inFlight = useRef(false);
  const [saving, setSaving] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  async function run<T>(action: () => Promise<ActionResult<T>>, onDone: (data: T) => void) {
    if (inFlight.current) return;
    inFlight.current = true;
    setSaving(true);
    setServerError(null);
    try {
      const result = await action();
      if (result.ok) onDone(result.data);
      else setServerError(result.error);
    } catch {
      setServerError("No pudimos guardar. Revisá tu conexión y volvé a intentar.");
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  }

  return { saving, serverError, run };
}

function Footer({ saving, onCancel, label, form }: { saving: boolean; onCancel: () => void; label: string; form: string }) {
  return (
    <div className="flex justify-end gap-2.5">
      <button type="button" className={menuButton.outline} onClick={onCancel} disabled={saving}>
        Cancelar
      </button>
      <button type="submit" form={form} className={menuButton.primary} disabled={saving} aria-disabled={saving}>
        {saving && <Spinner />}
        {saving ? "Guardando…" : label}
      </button>
    </div>
  );
}

/* ---------- section ---------- */

export function SectionDialog({
  open,
  section,
  onClose,
  onSaved,
}: {
  open: boolean;
  /** `null` creates a new one. */
  section: MenuSection | null;
  onClose: () => void;
  onSaved: (section: MenuSection, created: boolean) => void;
}) {
  return (
    <MenuDialogWithKey open={open}>
      {(key) => <SectionForm key={key} open={open} section={section} onClose={onClose} onSaved={onSaved} />}
    </MenuDialogWithKey>
  );
}

function SectionForm({ open, section, onClose, onSaved }: { open: boolean; section: MenuSection | null; onClose: () => void; onSaved: (section: MenuSection, created: boolean) => void }) {
  const formId = useId();
  const inputId = useId();
  const errorId = useId();
  const [name, setName] = useState(section?.name ?? "");
  const [touched, setTouched] = useState(false);
  const { saving, serverError, run } = useSave();
  const problem = nameProblem(name, MENU_LIMITS.sectionName, "Escribí el nombre de la sección.");
  const showProblem = touched ? problem : null;

  function submit(event: FormEvent) {
    event.preventDefault();
    setTouched(true);
    if (problem) return;
    void run(
      () => (section ? updateSection(section.id, name) : createSection(name)),
      (saved) => onSaved({ ...saved, categories: saved.categories ?? section?.categories ?? [] }, !section),
    );
  }

  return (
    <MenuDialog
      open={open}
      onClose={onClose}
      busy={saving}
      size="sm"
      title={section ? "Editar sección" : "Nueva sección"}
      description="Una sección agrupa categorías. Por ejemplo, Comidas o Bebidas."
      footer={<Footer saving={saving} onCancel={onClose} label={section ? "Guardar cambios" : "Crear sección"} form={formId} />}
    >
      <form id={formId} onSubmit={submit} noValidate className="grid gap-4">
        <div>
          <label htmlFor={inputId} className="mb-1.5 block text-[15px] font-semibold">
            Nombre de la sección
          </label>
          <input
            id={inputId}
            className={fieldClass}
            value={name}
            onChange={(event) => setName(event.target.value)}
            onBlur={() => setTouched(true)}
            placeholder="Ej: Comidas"
            maxLength={MENU_LIMITS.sectionName + 20}
            aria-invalid={Boolean(showProblem)}
            aria-describedby={showProblem ? errorId : undefined}
            autoFocus
            disabled={saving}
          />
          <InlineError id={errorId} message={showProblem} />
        </div>
        <FormAlert message={serverError} />
      </form>
    </MenuDialog>
  );
}

/* ---------- category ---------- */

export function CategoryDialog({
  open,
  category,
  sectionId,
  sections,
  onClose,
  onSaved,
}: {
  open: boolean;
  /** `null` creates a new one. */
  category: MenuCategory | null;
  /** The parent: preselected when creating, fixed when editing. */
  sectionId: string | null;
  sections: MenuSection[];
  onClose: () => void;
  onSaved: (category: MenuCategory, sectionId: string, created: boolean) => void;
}) {
  return (
    <MenuDialogWithKey open={open}>
      {(key) => (
        <CategoryForm key={key} open={open} category={category} sectionId={sectionId} sections={sections} onClose={onClose} onSaved={onSaved} />
      )}
    </MenuDialogWithKey>
  );
}

function CategoryForm({
  open,
  category,
  sectionId,
  sections,
  onClose,
  onSaved,
}: {
  open: boolean;
  category: MenuCategory | null;
  sectionId: string | null;
  sections: MenuSection[];
  onClose: () => void;
  onSaved: (category: MenuCategory, sectionId: string, created: boolean) => void;
}) {
  const formId = useId();
  const nameId = useId();
  const nameErrorId = useId();
  const sectionFieldId = useId();
  const sectionErrorId = useId();
  const [name, setName] = useState(category?.name ?? "");
  const [parentId, setParentId] = useState(sectionId ?? sections[0]?.id ?? "");
  const [touched, setTouched] = useState(false);
  const { saving, serverError, run } = useSave();
  const problem = nameProblem(name, MENU_LIMITS.categoryName, "Escribí el nombre de la categoría.");
  const parentProblem = parentId ? null : "Elegí la sección donde va esta categoría.";
  const editing = Boolean(category);

  function submit(event: FormEvent) {
    event.preventDefault();
    setTouched(true);
    if (problem || parentProblem) return;
    void run(
      () => (category ? updateCategory(category.id, name) : createCategory(parentId, name)),
      (saved) => onSaved({ ...saved, items: saved.items ?? category?.items ?? [] }, parentId, !category),
    );
  }

  return (
    <MenuDialog
      open={open}
      onClose={onClose}
      busy={saving}
      size="sm"
      title={editing ? "Editar categoría" : "Nueva categoría"}
      description="Una categoría agrupa platos parecidos. Por ejemplo, Pizzas o Cervezas."
      footer={<Footer saving={saving} onCancel={onClose} label={editing ? "Guardar cambios" : "Crear categoría"} form={formId} />}
    >
      <form id={formId} onSubmit={submit} noValidate className="grid gap-4">
        <div>
          <label htmlFor={nameId} className="mb-1.5 block text-[15px] font-semibold">
            Nombre de la categoría
          </label>
          <input
            id={nameId}
            className={fieldClass}
            value={name}
            onChange={(event) => setName(event.target.value)}
            onBlur={() => setTouched(true)}
            placeholder="Ej: Pizzas"
            aria-invalid={Boolean(touched && problem)}
            aria-describedby={touched && problem ? nameErrorId : undefined}
            autoFocus
            disabled={saving}
          />
          <InlineError id={nameErrorId} message={touched ? problem : null} />
        </div>
        <div>
          <div className="mb-1.5 flex items-center">
            <label htmlFor={sectionFieldId} className="text-[15px] font-semibold">
              Sección
            </label>
            {editing && (
              <HelpTip label="Ayuda: cambiar de sección" className="-my-3">
                Una categoría que ya existe no se puede pasar a otra sección. Si la necesitás en otra, creala de nuevo ahí.
              </HelpTip>
            )}
          </div>
          <select
            id={sectionFieldId}
            className={cn(fieldClass, "appearance-auto")}
            value={parentId}
            onChange={(event) => setParentId(event.target.value)}
            disabled={saving || editing}
            aria-invalid={Boolean(touched && parentProblem)}
            aria-describedby={touched && parentProblem ? sectionErrorId : undefined}
          >
            {sections.map((section) => (
              <option key={section.id} value={section.id}>
                {section.name}
              </option>
            ))}
          </select>
          <InlineError id={sectionErrorId} message={touched ? parentProblem : null} />
        </div>
        <FormAlert message={serverError} />
      </form>
    </MenuDialog>
  );
}

/**
 * Gives the form inside a fresh key each time the dialog opens, so its fields start from the
 * entity being edited instead of whatever was typed last time.
 */
function MenuDialogWithKey({ open, children }: { open: boolean; children: (key: number) => React.ReactNode }) {
  const [state, setState] = useState({ open, key: 0 });
  if (state.open !== open) setState({ open, key: open ? state.key + 1 : state.key });
  return <>{children(state.key)}</>;
}
