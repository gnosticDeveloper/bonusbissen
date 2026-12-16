"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Building2, Check, ChevronDown, Ellipsis, Settings, X } from "lucide-react";
import { selectStorefront } from "@/app/d/sign-in/actions";
import { cn } from "@/lib/helpers/utils";
import type { NavItem, NavSection } from "@/lib/navigation";
import type { StorefrontSummary } from "@/lib/types/point-program";
import type { AdminUserInfo } from "@/lib/types/user";
import { AvatarContent } from "./user-menu";

/** How many sections the bottom bar shows before "Más". */
const PRIMARY_COUNT = 4;

/** Personal routes reach the bottom bar only through "Más" (settings and profile also sit in the top bar). */
const ACCOUNT_SECTION_ID = "account";

/** Labels that fit a ~64px bottom-bar slot. Items not listed fall back to their full label (truncated). */
const SHORT_LABELS: Partial<Record<string, string>> = {
  home: "Inicio",
  points: "Puntos",
  redemptions: "Canjes",
  rewards: "Recompensas",
  customers: "Clientes",
  "join-qr": "QR",
  "menu-items-actions": "Menú",
  organization: "Negocio",
  billing: "Plan",
  employees: "Empleados",
  audit: "Auditoría",
  integrations: "Secretos",
};

/**
 * Splits the already role/module-filtered navigation: the first four non-account items go to the
 * bottom bar, everything else stays in the "Más" sheet, keeping its sections.
 */
export function splitMobileNav(sections: NavSection[]): { primary: NavItem[]; overflow: NavSection[] } {
  const primary = sections
    .filter((section) => section.id !== ACCOUNT_SECTION_ID)
    .flatMap((section) => section.items)
    .slice(0, PRIMARY_COUNT);
  const primaryIds = new Set(primary.map((item) => item.id));
  const overflow = sections
    .map((section) => ({ ...section, items: section.items.filter((item) => !primaryIds.has(item.id)) }))
    .filter((section) => section.items.length > 0);
  return { primary, overflow };
}

/** Switches the selected storefront (re-issues the session) and opens its home. Shared by the desktop and mobile switchers. */
export function useStorefrontSwitch(activeStorefrontId: string | undefined) {
  const router = useRouter();
  const [switching, setSwitching] = useState(false);
  const [error, setError] = useState("");

  async function switchTo(storefrontId: string, onSwitched?: VoidFunction) {
    if (storefrontId === activeStorefrontId || switching) return;
    setSwitching(true);
    setError("");
    try {
      const result = await selectStorefront(storefrontId);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      onSwitched?.();
      router.push(`/d/${storefrontId}/inicio`);
    } catch {
      setError("No pudimos cambiar de local. Intentá de nuevo.");
    } finally {
      setSwitching(false);
    }
  }

  return { switching, error, switchTo };
}

const iconButtonClass =
  "flex size-10 shrink-0 items-center justify-center rounded-xl text-foreground transition-colors hover:bg-foreground/10 motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

function MobileStorefrontSwitcher({ storefronts, activeStorefrontId }: { storefronts: StorefrontSummary[]; activeStorefrontId?: string }) {
  const [isOpen, setIsOpen] = useState(false);
  const { switching, error, switchTo } = useStorefrontSwitch(activeStorefrontId);
  const ref = useRef<HTMLDivElement>(null);
  const active = storefronts.find((storefront) => storefront.id === activeStorefrontId);
  const name = active?.name ?? "Local no disponible";
  const chipClass = "flex h-10 min-w-0 items-center gap-2 rounded-xl border border-border bg-background px-3 text-sm font-medium text-foreground";

  useEffect(() => {
    if (!isOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as Node)) setIsOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setIsOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [isOpen]);

  // A single storefront has nothing to switch to: show where you are, without a control.
  if (storefronts.length <= 1) {
    return (
      <div className={chipClass} data-guide="storefront-switcher">
        <Building2 className="size-4 shrink-0" aria-hidden="true" />
        <span className="sr-only">Local actual: </span>
        <span className="truncate">{name}</span>
      </div>
    );
  }

  return (
    <div ref={ref} className="relative min-w-0">
      <button
        type="button"
        aria-label={`Local actual: ${name}. Cambiar de local`}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        disabled={switching}
        onClick={() => setIsOpen((open) => !open)}
        data-guide="storefront-switcher"
        className={cn(
          chipClass,
          "w-full transition-colors hover:bg-foreground/10 focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground/70 disabled:opacity-50 motion-reduce:transition-none",
        )}
      >
        <Building2 className="size-4 shrink-0" aria-hidden="true" />
        <span className="truncate">{name}</span>
        <ChevronDown className={cn("size-4 shrink-0 transition-transform duration-200 motion-reduce:transition-none", isOpen && "rotate-180")} aria-hidden="true" />
      </button>

      <div
        role="listbox"
        aria-label="Locales disponibles"
        className={cn(
          "absolute right-0 top-[calc(100%+0.5rem)] z-40 w-64 max-w-[calc(100vw-2rem)] origin-top-right rounded-xl border border-border bg-card p-1.5 shadow-lg transition-[opacity,transform] duration-200 ease-out motion-reduce:transition-none",
          isOpen ? "visible scale-100 opacity-100" : "invisible pointer-events-none scale-95 opacity-0",
        )}
      >
        {storefronts.map((storefront) => {
          const selected = storefront.id === activeStorefrontId;
          return (
            <button
              key={storefront.id}
              type="button"
              role="option"
              aria-selected={selected}
              onClick={() => void switchTo(storefront.id, () => setIsOpen(false))}
              className={cn(
                "flex min-h-10 w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-foreground transition-colors duration-150 hover:bg-foreground/10 focus-visible:bg-foreground/10 focus-visible:outline-none",
                selected && "bg-foreground/10 font-semibold",
              )}
            >
              <span className="min-w-0 flex-1 wrap-break-word">{storefront.name}</span>
              {selected ? <Check className="size-4 shrink-0" aria-hidden="true" /> : null}
            </button>
          );
        })}
        {error ? (
          <p role="alert" className="px-3 py-2 text-xs text-foreground">
            {error}
          </p>
        ) : null}
      </div>
    </div>
  );
}

type MobileTopBarProps = {
  slug: string;
  user: AdminUserInfo | null;
  storefronts: StorefrontSummary[];
  activeStorefrontId?: string;
};

/** Mobile header: profile on the left; storefront switcher and settings on the right. */
export function MobileTopBar({ slug, user, storefronts, activeStorefrontId }: MobileTopBarProps) {
  const displayName = user?.name ?? user?.username ?? "Usuario";

  return (
    <header className="relative z-30 flex items-center justify-between gap-3 border-b border-border bg-card px-4 py-2.5 lg:hidden">
      <Link
        href={`/d/${slug}/perfil`}
        aria-label={`Mi perfil: ${displayName}`}
        className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary/10 text-sm font-semibold text-foreground transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        <AvatarContent avatarUrl={user?.avatarUrl} displayName={displayName} />
      </Link>

      <div className="flex min-w-0 items-center gap-1.5">
        <MobileStorefrontSwitcher storefronts={storefronts} activeStorefrontId={activeStorefrontId} />
        <Link href={`/d/${slug}/configuracion`} aria-label="Configuración" className={iconButtonClass}>
          <Settings className="size-5" aria-hidden="true" />
        </Link>
      </div>
    </header>
  );
}

/** "99+" from 100 on, so the count fits the icon corner. */
function badgeText(count: number): string {
  return count > 99 ? "99+" : String(count);
}

type MobileBottomNavProps = {
  slug: string;
  primary: NavItem[];
  overflow: NavSection[];
  /** Count per `NavItem.id` (e.g. pending redemptions); omitted when 0. */
  badges?: Partial<Record<string, number>>;
  moreOpen: boolean;
  onMoreOpenChange: (open: boolean) => void;
  /** Content of the "Más" sheet: the remaining navigation and the account controls. */
  children: React.ReactNode;
};

const barItemClass =
  "group flex min-w-0 flex-1 flex-col items-center gap-1 rounded-xl px-1 py-1 text-[11px] font-medium transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";
const pillClass = "relative flex h-8 w-14 items-center justify-center rounded-full transition-colors motion-reduce:transition-none";

/** Thumb-reachable navigation for the dashboard below `lg`, with the rest of the sections in a "Más" sheet. */
export function MobileBottomNav({ slug, primary, overflow, badges, moreOpen, onMoreOpenChange, children }: MobileBottomNavProps) {
  const pathname = usePathname();
  const moreButtonRef = useRef<HTMLButtonElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);

  const hrefOf = (item: NavItem) => `/d/${slug}${item.url}`;
  const overflowItems = overflow.flatMap((section) => section.items);
  const overflowActive = overflowItems.some((item) => pathname === hrefOf(item));
  const overflowBadge = overflowItems.some((item) => (badges?.[item.id] ?? 0) > 0);

  // Focus moves into the sheet when it opens and back to "Más" when it closes.
  useEffect(() => {
    if (moreOpen) closeButtonRef.current?.focus();
    else if (wasOpen.current) moreButtonRef.current?.focus();
    wasOpen.current = moreOpen;
  }, [moreOpen]);

  return (
    <>
      <nav aria-label="Navegación principal del panel" className="border-t border-border bg-card lg:hidden">
        <ul className="flex items-stretch gap-1 px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2">
          {primary.map((item) => {
            const Icon = item.icon;
            const href = hrefOf(item);
            const active = pathname === href;
            const badge = badges?.[item.id] ?? 0;

            return (
              <li key={item.id} className="flex min-w-0 flex-1">
                <Link
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={cn(barItemClass, active ? "text-foreground" : "text-foreground/80 hover:text-foreground")}
                >
                  <span className={cn(pillClass, active ? "bg-primary text-primary-foreground" : "group-hover:bg-foreground/10")}>
                    <Icon className="size-5" aria-hidden="true" />
                    {badge > 0 ? (
                      <span
                        aria-hidden="true"
                        data-guide={`nav-badge-${item.id}`}
                        className="absolute -top-1 right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-500 px-1 text-[10px] font-bold leading-none text-amber-950"
                      >
                        {badgeText(badge)}
                      </span>
                    ) : null}
                  </span>
                  <span className={cn("max-w-full truncate", active && "font-semibold")}>{SHORT_LABELS[item.id] ?? item.label}</span>
                  {badge > 0 ? <span className="sr-only">, {badge} {badge === 1 ? "pendiente" : "pendientes"}</span> : null}
                </Link>
              </li>
            );
          })}

          {overflow.length > 0 ? (
            <li className="flex min-w-0 flex-1">
              <button
                ref={moreButtonRef}
                type="button"
                onClick={() => onMoreOpenChange(true)}
                aria-haspopup="dialog"
                aria-expanded={moreOpen}
                className={cn(barItemClass, overflowActive ? "text-foreground" : "text-foreground/80 hover:text-foreground")}
              >
                <span className={cn(pillClass, overflowActive && "bg-primary text-primary-foreground")}>
                  <Ellipsis className="size-5" aria-hidden="true" />
                  {overflowBadge ? <span aria-hidden="true" className="absolute right-2.5 top-0.5 size-2 rounded-full bg-amber-500" /> : null}
                </span>
                <span className={cn("max-w-full truncate", overflowActive && "font-semibold")}>Más</span>
                {overflowBadge ? <span className="sr-only">, hay pendientes</span> : null}
              </button>
            </li>
          ) : null}
        </ul>
      </nav>

      {/* Backdrop of the "Más" sheet */}
      <div
        onClick={() => onMoreOpenChange(false)}
        aria-hidden="true"
        className={cn(
          "fixed inset-0 z-50 bg-foreground/40 transition-opacity duration-300 motion-reduce:transition-none lg:hidden",
          moreOpen ? "opacity-100" : "pointer-events-none opacity-0",
        )}
      />

      {/* "Más" bottom sheet: closed, it stays mounted but inert, so its links are neither visible nor focusable. */}
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Más secciones"
        inert={!moreOpen}
        className={cn(
          "fixed inset-x-0 bottom-0 z-50 flex max-h-[85svh] flex-col gap-4 rounded-t-[28px] border-t border-border bg-card px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 shadow-xl transition-transform duration-300 motion-reduce:transition-none lg:hidden",
          moreOpen ? "translate-y-0" : "translate-y-full",
        )}
      >
        <div className="flex items-center justify-between gap-3">
          <p className="font-serif text-lg font-semibold text-foreground">Más secciones</p>
          <button ref={closeButtonRef} type="button" onClick={() => onMoreOpenChange(false)} aria-label="Cerrar" className={iconButtonClass}>
            <X className="size-5" aria-hidden="true" />
          </button>
        </div>
        {children}
      </div>
    </>
  );
}
