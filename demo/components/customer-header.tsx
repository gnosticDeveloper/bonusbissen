"use client";

import Link from "next/link";
import { ArrowRight, UserRound } from "lucide-react";
import { BrandLockup } from "@/components/brand";
import { currentCustomer, useDemoState } from "@/lib/demo/store";

export function CustomerHeader({ authenticated = true }: { authenticated?: boolean }) {
  const state = useDemoState();
  const user = state ? currentCustomer(state) : null;

  return (
    <header className="relative z-10 mx-auto mb-6.5 flex w-full max-w-107.5 items-center justify-between px-5 pt-6">
      {authenticated ? (
        <Link
          href="/b/perfil"
          data-tour="customer-header"
          className="-m-1.5 flex items-center gap-2.5 rounded-2xl p-1.5 transition-colors hover:bg-foreground/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary motion-reduce:transition-none"
        >
          <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary text-primary-foreground">
            {user?.avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={user.avatarUrl} alt="" className="size-full object-cover" />
            ) : (
              <UserRound size={20} />
            )}
          </div>
          <div>
            <span className="mb-1 block text-[10px] font-bold tracking-[0.08em] text-foreground/80 uppercase">Buen día</span>
            <strong className="block text-sm tracking-[-0.2px] text-foreground">{user?.name ?? "Tu cuenta"}</strong>
            <span className="sr-only">Ver mi perfil</span>
          </div>
        </Link>
      ) : (
        <BrandLockup size="sm" />
      )}

      {!authenticated && (
        <Link
          href="/sign-in"
          className="inline-flex min-h-10 items-center gap-2 rounded-full bg-primary px-4 text-sm font-bold text-primary-foreground transition-colors hover:bg-primary/90"
        >
          Ingresar
          <ArrowRight size={15} aria-hidden="true" />
        </Link>
      )}
    </header>
  );
}
