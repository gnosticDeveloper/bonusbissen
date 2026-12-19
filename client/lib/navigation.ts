import type { LucideIcon } from "lucide-react";
import type { UserRole } from "@/lib/types/user";

export interface NavItem {
  id: string;
  label: string;
  icon: LucideIcon;
  roles: UserRole[];
  url: string;
  available: boolean;
  show: boolean;
  subgroup?: string;
  /** Product module the route belongs to; the sidebar hides it when that module is off. */
  module?: NavModule;
}

/** Modules a business may or may not have enabled. Items without a module always show. */
export type NavModule = "points" | "menu";

/** Agrupación de la navegación del panel: rutas del local seleccionado vs. rutas de la organización. */
export interface NavSection {
  id: string;
  label: string;
  items: NavItem[];
}
