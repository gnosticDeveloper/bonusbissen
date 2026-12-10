import { getCurrentUser } from "@/app/d/[slug]/actions";
import { ErrorState } from "@/components/error-state";
import { requireDashboardSession } from "@/lib/auth/session";
import { UserRole } from "@/lib/types/user";
import { getMenu, getMenuStorefronts } from "./actions";
import { MenuWorkspace } from "./_components/menu-workspace";

export default async function MenuPage() {
  const { sf } = await requireDashboardSession();
  const [currentUser, menu, storefronts] = await Promise.all([getCurrentUser(), getMenu(), getMenuStorefronts()]);

  // Viewing is open to cashiers; every change is ADMIN-only (the backend and each action check it too).
  const isAdmin = currentUser.ok && currentUser.data.role.toUpperCase() === UserRole.ADMIN;

  if (!menu.ok) {
    return (
      <main className="mx-auto flex w-full max-w-lg flex-col gap-5 py-10 text-foreground">
        <h1 className="text-3xl font-bold tracking-tight">Menú digital</h1>
        <ErrorState title="No pudimos cargar el menú" description={menu.error} />
      </main>
    );
  }

  const all = storefronts.ok ? storefronts.data : [];
  const current = all.find((storefront) => storefront.id === sf);

  return (
    <MenuWorkspace
      // A different storefront (or a fresh read after switching) starts from its own menu.
      key={menu.data.storefrontId}
      initialMenu={menu.data}
      canEdit={isAdmin}
      storefront={{ name: current?.name ?? "tu sucursal", color: current?.color ?? null }}
      copyTargets={all.filter((storefront) => storefront.id !== sf)}
    />
  );
}
