"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Compass, House, LogOut, UserRound } from "lucide-react";
import { ActionsMenu } from "@/components/actions-menu";
import { buttonVariants } from "@/components/ui/button";
import { customerSignOut } from "@/lib/demo/actions";
import { currentCustomer, useDemoState } from "@/lib/demo/store";

/**
 * Signed-in customer's avatar and name in the landing top bar; opens the account actions.
 * Without a demo customer session it shows the "Probar la demo" anchor instead.
 */
export function LandingAccountMenu() {
  const router = useRouter();
  const state = useDemoState();
  const user = state ? currentCustomer(state) : null;
  const [signingOut, startSignOut] = useTransition();

  if (!user) {
    return (
      <a href="#probar" className={buttonVariants({ variant: "outline", className: "h-10 rounded-full px-4" })}>
        Probar la demo
      </a>
    );
  }

  const displayName = user.name || user.username;

  return (
    <ActionsMenu
      label={`Menú de ${displayName}`}
      className="gap-2.5 rounded-full border-border px-1.5 pr-3 sm:pr-4"
      trigger={
        <>
          <span className="flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary text-sm font-semibold text-primary-foreground">
            {user.avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={user.avatarUrl} alt="" className="size-full object-cover" />
            ) : (
              displayName.charAt(0).toUpperCase()
            )}
          </span>
          <span className="max-w-32 truncate text-sm font-medium sm:max-w-48">{signingOut ? "Cerrando sesión…" : displayName}</span>
        </>
      }
      items={[
        { label: "Ir al inicio", icon: <House />, onSelect: () => router.push("/b") },
        { label: "Descubrir negocios", icon: <Compass />, onSelect: () => router.push("/descubrir") },
        { label: "Ver perfil", icon: <UserRound />, onSelect: () => router.push("/b/perfil") },
        { label: "Cerrar sesión", icon: <LogOut />, destructive: true, onSelect: () => startSignOut(async () => await customerSignOut()) },
      ]}
    />
  );
}
