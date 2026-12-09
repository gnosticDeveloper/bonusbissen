"use client";

import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "motion/react";
import { Copy, Eye, FolderPlus, ListPlus, Pencil, Plus, Trash2, UtensilsCrossed } from "lucide-react";
import { ActionsMenu } from "@/components/actions-menu";
import { useToast } from "@/components/toast";
import type { Menu, MenuCategory, MenuItem, MenuSection } from "@/lib/types/menu";
import type { Storefront } from "@/lib/types/storefront";
import { findCategory, formatMenuPrice, optionGroupsLabel, plural, sectionItemCount } from "@/lib/helpers/menu";
import { cn } from "@/lib/helpers/utils";
import { deleteCategory, deleteItem, deleteSection, setItemAvailability } from "../actions";
import { CopyDialog } from "./copy-dialog";
import { DeleteDialog, type DeleteRequest } from "./delete-dialog";
import { ItemDialog } from "./item-dialog";
import { MenuDialog } from "./menu-dialog";
import { MenuPreview } from "./menu-preview";
import { AvailabilityLabel, Chip, HelpTip, availabilityClass, menuButton } from "./menu-ui";
import { CategoryDialog, SectionDialog } from "./name-dialogs";

type Props = {
  initialMenu: Menu;
  canEdit: boolean;
  storefront: { name: string; color: string | null };
  /** Other storefronts of the organization, for "Copiar a otra sucursal". */
  copyTargets: Storefront[];
};

type SectionDialogState = { open: boolean; section: MenuSection | null };
type CategoryDialogState = { open: boolean; category: MenuCategory | null; sectionId: string | null };
type ItemDialogState = { open: boolean; item: MenuItem | null; categoryId: string };

/* ---------- pure updates of the menu tree ---------- */

const mapSections = (menu: Menu, change: (section: MenuSection) => MenuSection): Menu => ({ ...menu, sections: menu.sections.map(change) });
const mapCategories = (menu: Menu, change: (category: MenuCategory) => MenuCategory): Menu =>
  mapSections(menu, (section) => ({ ...section, categories: section.categories.map(change) }));

export function MenuWorkspace({ initialMenu, canEdit, storefront, copyTargets }: Props) {
  const notify = useToast();
  const reduceMotion = useReducedMotion();
  const [menu, setMenu] = useState(initialMenu);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [revealId, setRevealId] = useState<string | null>(null);
  const [togglingIds, setTogglingIds] = useState<ReadonlySet<string>>(new Set());
  const togglingRef = useRef(new Set<string>());

  const [sectionDialog, setSectionDialog] = useState<SectionDialogState>({ open: false, section: null });
  const [categoryDialog, setCategoryDialog] = useState<CategoryDialogState>({ open: false, category: null, sectionId: null });
  const [itemDialog, setItemDialog] = useState<ItemDialogState>({ open: false, item: null, categoryId: "" });
  const [deleteRequest, setDeleteRequest] = useState<DeleteRequest | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [copyOpen, setCopyOpen] = useState(false);

  // A selection can't outlive its category (deleted here, or gone after a refetch).
  const selected = findCategory(menu, selectedId);

  // Bring a just-created or just-moved-to element into view, and mark it for a moment.
  useEffect(() => {
    if (!revealId) return;
    document.querySelector(`[data-reveal="${CSS.escape(revealId)}"]`)?.scrollIntoView({ block: "nearest", behavior: reduceMotion ? "auto" : "smooth" });
    const timer = setTimeout(() => setRevealId(null), 2400);
    return () => clearTimeout(timer);
  }, [revealId, reduceMotion]);

  const revealClass = (id: string) => (revealId === id ? "ring-2 ring-primary ring-offset-2 ring-offset-card" : "");

  /* ---------- sections ---------- */

  function onSectionSaved(saved: MenuSection, created: boolean) {
    setMenu((current) =>
      created
        ? { ...current, sections: [...current.sections, { ...saved, categories: saved.categories ?? [] }] }
        : mapSections(current, (section) => (section.id === saved.id ? { ...section, name: saved.name } : section)),
    );
    setSectionDialog({ open: false, section: null });
    notify(created ? `Sección “${saved.name}” creada.` : "Sección guardada.");
    if (created) setRevealId(saved.id);
  }

  function askDeleteSection(section: MenuSection) {
    const categories = section.categories.length;
    const items = sectionItemCount(section);
    const lost =
      categories === 0
        ? "Está vacía."
        : `También se eliminan ${plural(categories, "categoría", "categorías")} y ${plural(items, "plato", "platos")}, con todas sus opciones.`;
    setDeleteRequest({
      title: `¿Eliminar la sección ${section.name}?`,
      message: `Vas a eliminar la sección ${section.name}. ${lost}`,
      light: categories === 0,
      confirmLabel: "Eliminar sección",
      action: () => deleteSection(section.id),
      onDeleted: () => {
        setMenu((current) => ({ ...current, sections: current.sections.filter((candidate) => candidate.id !== section.id) }));
        if (selected?.section.id === section.id) setSelectedId(null);
        setDeleteRequest(null);
        notify(`Sección “${section.name}” eliminada.`);
      },
    });
  }

  /* ---------- categories ---------- */

  function onCategorySaved(saved: MenuCategory, sectionId: string, created: boolean) {
    setMenu((current) =>
      created
        ? mapSections(current, (section) =>
            section.id === sectionId ? { ...section, categories: [...section.categories, { ...saved, items: saved.items ?? [] }] } : section,
          )
        : mapCategories(current, (category) => (category.id === saved.id ? { ...category, name: saved.name } : category)),
    );
    setCategoryDialog({ open: false, category: null, sectionId: null });
    notify(created ? `Categoría “${saved.name}” creada.` : "Categoría guardada.");
    if (created) {
      setSelectedId(saved.id);
      setRevealId(saved.id);
    }
  }

  function askDeleteCategory(category: MenuCategory) {
    const items = category.items.length;
    setDeleteRequest({
      title: `¿Eliminar la categoría ${category.name}?`,
      message:
        items === 0
          ? `Vas a eliminar la categoría ${category.name}. Está vacía.`
          : `Vas a eliminar la categoría ${category.name} y ${items === 1 ? "su plato" : `sus ${items} platos`}, con todas sus opciones.`,
      light: items === 0,
      confirmLabel: "Eliminar categoría",
      action: () => deleteCategory(category.id),
      onDeleted: () => {
        setMenu((current) => mapSections(current, (section) => ({ ...section, categories: section.categories.filter((candidate) => candidate.id !== category.id) })));
        if (selectedId === category.id) setSelectedId(null);
        setDeleteRequest(null);
        notify(`Categoría “${category.name}” eliminada.`);
      },
    });
  }

  /* ---------- items ---------- */

  function onItemSaved(saved: MenuItem, categoryId: string, created: boolean) {
    setMenu((current) =>
      mapCategories(current, (category) => {
        if (category.id !== categoryId) return category;
        return created
          ? { ...category, items: [...category.items, saved] }
          : { ...category, items: category.items.map((item) => (item.id === saved.id ? saved : item)) };
      }),
    );
    setItemDialog({ open: false, item: null, categoryId: "" });
    notify(created ? `Plato “${saved.name}” creado.` : `Cambios de “${saved.name}” guardados.`);
    setSelectedId(categoryId);
    setRevealId(saved.id);
  }

  function askDeleteItem(item: MenuItem) {
    const groups = item.optionGroups.length;
    const options = item.optionGroups.reduce((total, group) => total + group.options.length, 0);
    setDeleteRequest({
      title: `¿Eliminar ${item.name}?`,
      message:
        groups === 0
          ? `El plato ${item.name} deja de estar en tu menú.`
          : `Vas a eliminar el plato ${item.name} con ${plural(groups, "grupo de opciones", "grupos de opciones")} (${plural(options, "opción", "opciones")}).`,
      light: groups === 0,
      confirmLabel: "Eliminar plato",
      action: () => deleteItem(item.id),
      onDeleted: () => {
        setMenu((current) => mapCategories(current, (category) => ({ ...category, items: category.items.filter((candidate) => candidate.id !== item.id) })));
        setDeleteRequest(null);
        setItemDialog({ open: false, item: null, categoryId: "" });
        notify(`Plato “${item.name}” eliminado.`);
      },
    });
  }

  /** Optimistic: the chip flips at once and flips back if the backend says no. */
  async function toggleAvailability(item: MenuItem) {
    if (togglingRef.current.has(item.id)) return;
    const next = !item.available;
    const setAvailable = (available: boolean) =>
      setMenu((current) =>
        mapCategories(current, (category) => ({
          ...category,
          items: category.items.map((candidate) => (candidate.id === item.id ? { ...candidate, available } : candidate)),
        })),
      );
    const setBusy = (busy: boolean) => {
      if (busy) togglingRef.current.add(item.id);
      else togglingRef.current.delete(item.id);
      setTogglingIds(new Set(togglingRef.current));
    };

    setBusy(true);
    setAvailable(next);
    try {
      const result = await setItemAvailability(item.id, next);
      if (result.ok) {
        setAvailable(result.data.available);
        notify(result.data.available ? `${item.name} vuelve a estar disponible.` : `${item.name} quedó como no disponible.`);
      } else {
        setAvailable(item.available);
        notify(`No pudimos cambiar la disponibilidad de ${item.name}. ${result.error}`, "error");
      }
    } catch {
      setAvailable(item.available);
      notify(`No pudimos cambiar la disponibilidad de ${item.name}. Revisá tu conexión.`, "error");
    } finally {
      setBusy(false);
    }
  }

  const hasSections = menu.sections.length > 0;
  const hasCategories = menu.sections.some((section) => section.categories.length > 0);

  return (
    <main className="mx-auto flex w-full flex-col gap-4 text-foreground lg:h-full lg:min-h-0">
      {/* Header */}
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-3">
        <div className="flex items-center">
          <h1 className="text-3xl font-bold tracking-tight sm:text-[2rem]">Menú digital</h1>
          <HelpTip label="Ayuda: qué es el menú digital" guide="menu-help">
            Lo que cargues acá lo ven tus clientes desde el celular, en el menú de {storefront.name}. Los platos no disponibles no se muestran.
          </HelpTip>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <button type="button" className={menuButton.outline} onClick={() => setPreviewOpen(true)} aria-haspopup="dialog" data-guide="menu-preview">
            <Eye className="size-4" aria-hidden="true" />
            Ver como cliente
          </button>
          {canEdit && (
            <button type="button" className={menuButton.outline} onClick={() => setCopyOpen(true)} aria-haspopup="dialog" disabled={!hasSections} data-guide="menu-copy">
              <Copy className="size-4" aria-hidden="true" />
              Copiar a otra sucursal
            </button>
          )}
        </div>
      </header>

      <div className="grid gap-5 lg:min-h-0 lg:flex-1 lg:grid-cols-[19rem_1fr]">
        {/* Left: sections and their categories */}
        <section aria-labelledby="menu-sections-heading" data-guide="menu-sections" className="flex min-h-0 flex-col rounded-2xl border border-border bg-card">
          <div className="flex shrink-0 items-center px-4 pt-2.5 pb-1">
            <h2 id="menu-sections-heading" className="text-lg font-bold">
              Secciones
            </h2>
            <HelpTip label="Ayuda: secciones y categorías">
              Una sección agrupa categorías. Por ejemplo, Comidas tiene Pizzas y Postres. Elegí una categoría para ver sus platos.
            </HelpTip>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-2.5 pb-3 max-lg:max-h-[60vh]">
            {!hasSections && (
              <div className="mx-1.5 mt-2 rounded-xl border border-dashed border-border px-4 py-6 text-center">
                <p className="text-[15px] font-semibold">Tu menú todavía está vacío</p>
                <p className="mt-1 text-sm leading-relaxed text-foreground/75">
                  {canEdit ? "Empezá creando una sección, por ejemplo Comidas o Bebidas." : "Cuando alguien que administra el negocio lo cargue, lo vas a ver acá."}
                </p>
              </div>
            )}

            {menu.sections.map((section) => (
              <div key={section.id} data-reveal={section.id} className={cn("mt-2 rounded-xl transition-shadow first:mt-0", revealClass(section.id))}>
                <div className="flex items-center gap-1 pl-3">
                  <h3 className="min-w-0 flex-1 truncate text-[15px] font-semibold text-foreground/70" title={section.name}>
                    {section.name}
                  </h3>
                  {canEdit && (
                    <ActionsMenu
                      label={`Acciones de la sección ${section.name}`}
                      className="size-11 border-transparent bg-transparent"
                      items={[
                        {
                          label: "Agregar categoría acá",
                          icon: <ListPlus className="size-4" aria-hidden="true" />,
                          onSelect: () => setCategoryDialog({ open: true, category: null, sectionId: section.id }),
                        },
                        { label: "Cambiar nombre", icon: <Pencil className="size-4" aria-hidden="true" />, onSelect: () => setSectionDialog({ open: true, section }) },
                        { label: "Eliminar sección", icon: <Trash2 className="size-4" aria-hidden="true" />, destructive: true, onSelect: () => askDeleteSection(section) },
                      ]}
                    />
                  )}
                </div>

                {section.categories.length === 0 ? (
                  <p className="px-3 pb-2 text-sm text-foreground/65">Sin categorías todavía.</p>
                ) : (
                  <ul className="flex flex-col gap-0.5">
                    {section.categories.map((category) => {
                      const isSelected = category.id === selectedId;
                      return (
                        <li key={category.id}>
                          <button
                            type="button"
                            data-reveal={category.id}
                            aria-pressed={isSelected}
                            onClick={() => setSelectedId(category.id)}
                            className={cn(
                              "flex min-h-11 w-full items-center justify-between gap-2 rounded-lg border px-3 text-left text-[15px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary motion-reduce:transition-none",
                              isSelected ? "border-primary bg-primary/10 font-bold" : "border-transparent hover:bg-foreground/5",
                              revealClass(category.id),
                            )}
                          >
                            <span className="min-w-0 truncate">{category.name}</span>
                            <Chip>
                              {category.items.length}
                              <span className="sr-only"> {category.items.length === 1 ? "plato" : "platos"}</span>
                            </Chip>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            ))}
          </div>

          {canEdit && (
            <div className="grid shrink-0 gap-2 border-t border-border p-3" data-guide="menu-build">
              <button
                type="button"
                className={menuButton.outline}
                onClick={() => setCategoryDialog({ open: true, category: null, sectionId: selected?.section.id ?? menu.sections[0]?.id ?? null })}
                disabled={!hasSections}
              >
                <ListPlus className="size-4" aria-hidden="true" />
                Agregar categoría
              </button>
              <button type="button" className={hasSections ? menuButton.outline : menuButton.primary} onClick={() => setSectionDialog({ open: true, section: null })}>
                <FolderPlus className="size-4" aria-hidden="true" />
                Agregar sección
              </button>
            </div>
          )}
        </section>

        {/* Right: the items of the selected category */}
        <section aria-labelledby="menu-items-heading" data-guide="menu-items" className="flex min-h-0 flex-col rounded-2xl border border-border bg-card max-lg:min-h-96">
          {!selected ? (
            <>
              <h2 id="menu-items-heading" className="sr-only">
                Platos
              </h2>
              <div className="m-auto max-w-sm px-6 py-12 text-center">
                <div className="mx-auto mb-4 grid size-14 place-items-center rounded-2xl bg-primary/10">
                  <UtensilsCrossed className="size-6" aria-hidden="true" />
                </div>
                <p className="text-lg font-semibold">
                  {hasCategories ? "Elegí una categoría" : hasSections ? "Creá tu primera categoría" : "Creá tu primera sección"}
                </p>
                <p className="mt-1.5 text-[15px] leading-relaxed text-foreground/75">
                  {hasCategories
                    ? "Tocá una categoría de la lista para ver sus platos y editarlos."
                    : hasSections
                      ? "Los platos van dentro de una categoría, por ejemplo Pizzas."
                      : "Primero armá una sección, después sus categorías y por último los platos."}
                </p>
              </div>
            </>
          ) : (
            <>
              <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-2.5">
                <div className="flex min-w-0 items-center gap-2.5">
                  <h2 id="menu-items-heading" className="truncate text-lg font-bold">
                    {selected.category.name}
                  </h2>
                  <Chip>{selected.section.name}</Chip>
                  {canEdit && (
                    <ActionsMenu
                      label={`Acciones de la categoría ${selected.category.name}`}
                      className="size-11 border-transparent bg-transparent"
                      items={[
                        {
                          label: "Cambiar nombre",
                          icon: <Pencil className="size-4" aria-hidden="true" />,
                          onSelect: () => setCategoryDialog({ open: true, category: selected.category, sectionId: selected.section.id }),
                        },
                        { label: "Eliminar categoría", icon: <Trash2 className="size-4" aria-hidden="true" />, destructive: true, onSelect: () => askDeleteCategory(selected.category) },
                      ]}
                    />
                  )}
                </div>
                {canEdit && (
                  <button type="button" className={menuButton.primary} onClick={() => setItemDialog({ open: true, item: null, categoryId: selected.category.id })}>
                    <Plus className="size-4" aria-hidden="true" />
                    Agregar plato
                  </button>
                )}
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto">
                {selected.category.items.length === 0 ? (
                  <p className="px-4 py-8 text-[15px] leading-relaxed text-foreground/75">
                    Esta categoría todavía no tiene platos.{canEdit && " Tocá “Agregar plato” para crear el primero."}
                  </p>
                ) : (
                  <ul>
                    {selected.category.items.map((item) => {
                      const editingThis = itemDialog.open && itemDialog.item?.id === item.id;
                      const toggling = togglingIds.has(item.id);
                      return (
                        <li
                          key={item.id}
                          data-reveal={item.id}
                          className={cn(
                            "flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-border px-4 py-3 transition-shadow last:border-b-0 sm:flex-nowrap",
                            editingThis && "bg-primary/5 shadow-[inset_4px_0_0_var(--primary)]",
                            revealClass(item.id),
                          )}
                        >
                          <div className="min-w-0 basis-full sm:basis-auto sm:flex-1">
                            <p className="font-bold">{item.name}</p>
                            {item.description && <p className="line-clamp-2 text-sm leading-snug text-foreground/70">{item.description}</p>}
                          </div>
                          <Chip>{optionGroupsLabel(item.optionGroups.length)}</Chip>
                          <span className="ml-auto w-24 shrink-0 text-right font-bold tabular-nums">{formatMenuPrice(item.price)}</span>
                          {canEdit ? (
                            <button
                              type="button"
                              onClick={() => void toggleAvailability(item)}
                              disabled={toggling}
                              aria-label={`${item.name}: ${item.available ? "disponible" : "no disponible"}. Tocá para marcarlo como ${item.available ? "no disponible" : "disponible"}.`}
                              title={item.available ? "Tocá para marcarlo como no disponible" : "Tocá para marcarlo como disponible"}
                              data-guide="menu-availability"
                              className={cn(
                                "inline-flex h-11 w-40 shrink-0 items-center justify-center gap-1.5 rounded-full border text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60 motion-reduce:transition-none",
                                availabilityClass(item.available),
                              )}
                            >
                              <AvailabilityLabel available={item.available} />
                            </button>
                          ) : (
                            <span className={cn("inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3 text-sm font-semibold", availabilityClass(item.available))}>
                              <AvailabilityLabel available={item.available} />
                            </span>
                          )}
                          {canEdit && (
                            <button
                              type="button"
                              className={editingThis ? menuButton.primary : menuButton.outline}
                              onClick={() => setItemDialog({ open: true, item, categoryId: selected.category.id })}
                              aria-haspopup="dialog"
                            >
                              <Pencil className="size-4" aria-hidden="true" />
                              Editar<span className="sr-only"> {item.name}</span>
                            </button>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </>
          )}
        </section>
      </div>

      {/* Dialogs */}
      <MenuDialog
        open={previewOpen}
        onClose={() => setPreviewOpen(false)}
        title="Así ven tus clientes tu menú"
        description="Es el menú de esta sucursal en el celular, con su color. Los platos y opciones no disponibles no se muestran."
      >
        <MenuPreview menu={menu} storefrontName={storefront.name} color={storefront.color} />
      </MenuDialog>

      {canEdit && (
        <>
          <SectionDialog open={sectionDialog.open} section={sectionDialog.section} onClose={() => setSectionDialog({ open: false, section: null })} onSaved={onSectionSaved} />
          <CategoryDialog
            open={categoryDialog.open}
            category={categoryDialog.category}
            sectionId={categoryDialog.sectionId}
            sections={menu.sections}
            onClose={() => setCategoryDialog({ open: false, category: null, sectionId: null })}
            onSaved={onCategorySaved}
          />
          <ItemDialog
            open={itemDialog.open}
            item={itemDialog.item}
            categoryId={itemDialog.categoryId}
            sections={menu.sections}
            onClose={() => setItemDialog({ open: false, item: null, categoryId: "" })}
            onSaved={onItemSaved}
            onDelete={askDeleteItem}
          />
          <DeleteDialog request={deleteRequest} onClose={() => setDeleteRequest(null)} />
          <CopyDialog
            open={copyOpen}
            currentName={storefront.name}
            targets={copyTargets}
            onClose={() => setCopyOpen(false)}
            onCopied={(target) => {
              setCopyOpen(false);
              notify(`Menú copiado a ${target.name}.`);
            }}
          />
        </>
      )}
    </main>
  );
}
