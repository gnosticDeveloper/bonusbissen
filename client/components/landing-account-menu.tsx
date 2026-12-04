"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Compass, House, LogOut, UserRound } from "lucide-react";
import { ActionsMenu } from "@/components/actions-menu";
import { signOut } from "@/app/b/actions";
import type { UserInfo } from "@/lib/types/customer";

/** Signed-in customer's avatar and name in the landing top bar; opens the account actions. */
export function LandingAccountMenu({ user }: { user: UserInfo }) {
  const router = useRouter();
  const [signingOut, startSignOut] = useTransition();
  const displayName = user.name || user.username;

  return (
    <ActionsMenu
      label={`Menú de ${displayName}`}
      className="gap-2.5 rounded-full border-border px-1.5 pr-3 sm:pr-4"
      trigger={
        <>
          <span className="flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary text-sm font-semibold text-primary-foreground">
            {user.avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- image optimization is disabled in next.config.ts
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
        { label: "Cerrar sesión", icon: <LogOut />, destructive: true, onSelect: () => startSignOut(async () => await signOut()) },
      ]}
    />
  );
}
