"use client";

import { useState } from "react";
import type { Menu } from "@/lib/types/menu";
import { brandColorVars } from "@/lib/helpers/color";
import { formatMenuPrice } from "@/lib/helpers/menu";
import { cn } from "@/lib/helpers/utils";

/**
 * What customers get: the public view drops sold-out items and options, and sections or
 * categories left with nothing to order (`MenuService.getPublic`). Same filter here.
 */
function publicSections(menu: Menu) {
  return menu.sections
    .map((section) => ({
      ...section,
      categories: section.categories
        .map((category) => ({
          ...category,
          items: category.items
            .filter((item) => item.available)
            .map((item) => ({
              ...item,
              optionGroups: item.optionGroups
                .map((group) => ({ ...group, options: group.options.filter((option) => option.available) }))
                .filter((group) => group.options.length > 0),
            })),
        }))
        .filter((category) => category.items.length > 0),
    }))
    .filter((section) => section.categories.length > 0);
}

/**
 * The menu as a customer sees it on the phone, styled like a printed menu board (the two
 * reference menus): the storefront's color as the board, section names set large, category
 * names in an accent, and dotted leaders from each dish to its price. No photos.
 * The content is `inert`: it's a picture of the page, not a page to use.
 */
export function MenuPreview({ menu, storefrontName, color }: { menu: Menu; storefrontName: string; color: string | null }) {
  const sections = publicSections(menu);
  const [activeId, setActiveId] = useState<string | null>(null);
  const active = sections.find((section) => section.id === activeId) ?? sections[0] ?? null;

  return (
    <div className="flex flex-col gap-4">
      {sections.length > 1 && (
        <div role="group" aria-label="Sección del menú" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
          {sections.map((section) => {
            const selected = section.id === active?.id;
            return (
              <button
                key={section.id}
                type="button"
                aria-pressed={selected}
                onClick={() => setActiveId(section.id)}
                className={cn(
                  "h-11 shrink-0 rounded-full border px-4 text-[15px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary motion-reduce:transition-none",
                  selected ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-foreground/80 hover:bg-foreground/10",
                )}
              >
                {section.name}
              </button>
            );
          })}
        </div>
      )}

      <div className="mx-auto w-full max-w-94 overflow-hidden rounded-[28px] border-[6px] border-foreground/15 bg-background shadow-[0_14px_40px_rgba(0,0,0,0.25)]">
        <div
          role="region"
          aria-label={`Menú de ${storefrontName} en el celular`}
          tabIndex={0}
          className="h-[min(40rem,62dvh)] overflow-y-auto overscroll-contain focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
        >
          <div inert style={brandColorVars(color)} className="min-h-full bg-brand p-3 text-brand-contrast">
            <header className="px-3 pt-5 pb-6 text-center">
              <p className="text-[13px] font-semibold tracking-wide opacity-75">{storefrontName}</p>
              <p className="mt-1 text-[38px] font-bold leading-none tracking-tight">{active?.name ?? "Menú"}</p>
            </header>

            {!active ? (
              <div className="rounded-[22px] bg-black/60 px-5 py-10 text-center text-[15px] leading-relaxed text-white">
                Todavía no hay platos disponibles. Cuando cargues alguno, tus clientes lo van a ver acá.
              </div>
            ) : (
              <div className="rounded-[22px] bg-black/60 px-5 pt-6 pb-7 text-white">
                {active.categories.map((category) => (
                  <section key={category.id} className="mb-7 last:mb-0">
                    <h3 className="mb-3 text-xl font-bold tracking-tight text-[color-mix(in_oklab,var(--brand,var(--primary))_35%,white)]">{category.name}</h3>
                    <ul className="flex flex-col gap-3.5">
                      {category.items.map((item) => (
                        <li key={item.id}>
                          <div className="flex items-baseline gap-2">
                            <span className="text-[15px] font-bold leading-snug">{item.name}</span>
                            <span aria-hidden="true" className="min-w-4 flex-1 translate-y-[-3px] border-b border-dotted border-white/35" />
                            <span className="shrink-0 text-[15px] font-bold tabular-nums">{formatMenuPrice(item.price)}</span>
                          </div>
                          {item.description && <p className="mt-0.5 text-[13px] leading-snug text-white/75">{item.description}</p>}
                          {item.optionGroups.map((group) => (
                            <p key={group.id} className="mt-1 text-[12px] leading-snug text-white/65">
                              <span className="font-semibold text-white/80">{group.name}:</span>{" "}
                              {group.options
                                .map((option) => (option.priceDelta > 0 ? `${option.name} (+${formatMenuPrice(option.priceDelta)})` : option.name))
                                .join(", ")}
                            </p>
                          ))}
                        </li>
                      ))}
                    </ul>
                  </section>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
