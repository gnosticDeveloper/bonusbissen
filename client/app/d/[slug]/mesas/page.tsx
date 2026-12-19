import type { ReactNode } from "react";
import { ErrorState } from "@/components/error-state";
import { dashboardRequest } from "@/lib/api";
import { requireDashboardSession } from "@/lib/auth/session";
import type { Storefront } from "@/lib/types/storefront";
import { UserRole } from "@/lib/types/user";
import { getPendingOrdersByTable, getTables } from "./actions";
import { TablesHeader } from "./_components/tables-header";
import { TablesWorkspace } from "./_components/tables-workspace";

function Notice({ storefrontName, children }: { storefrontName: string | null; children: ReactNode }) {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-5 text-foreground">
      <TablesHeader storefrontName={storefrontName} />
      {children}
    </main>
  );
}

export default async function TablesPage({ params }: { params: Promise<{ slug: string }> }) {
  const [{ slug }, { sf, role }] = await Promise.all([params, requireDashboardSession()]);
  // Viewing is open to cashiers; creating and editing are ADMIN-only (the backend and each action check it too).
  const isAdmin = role === UserRole.ADMIN;

  if (!sf) {
    return (
      <Notice storefrontName={null}>
        <ErrorState title="Elegí una sucursal" description="Las mesas pertenecen a una sucursal. Elegí una para ver las suyas." />
      </Notice>
    );
  }

  const [storefronts, tables, pending] = await Promise.all([
    // For the name and the online check. If it fails, the backend still refuses tables for online storefronts.
    dashboardRequest<Storefront[]>("/storefronts", { cache: "no-store" }),
    getTables(),
    getPendingOrdersByTable(),
  ]);
  const storefront = storefronts.ok ? storefronts.data.find((candidate) => candidate.id === sf) : undefined;
  const storefrontName = storefront?.name ?? null;

  // The backend refuses tables for online storefronts: say so instead of offering a form that can't work.
  if (storefront?.online) {
    return (
      <Notice storefrontName={storefrontName}>
        <ErrorState
          title="Esta sucursal es online"
          description="Las mesas son solo para locales físicos. Cambiá a una sucursal física para cargar sus mesas."
        />
      </Notice>
    );
  }

  if (!tables.ok) {
    return (
      <Notice storefrontName={storefrontName}>
        <ErrorState title="No pudimos cargar las mesas" description={tables.error} />
      </Notice>
    );
  }

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-5 text-foreground">
      <TablesWorkspace
        // A different storefront starts from its own tables.
        key={sf}
        slug={slug}
        storefrontId={sf}
        storefrontName={storefrontName}
        initialTables={tables.data}
        pending={pending.ok ? pending.data : null}
        canEdit={isAdmin}
      />
    </main>
  );
}
