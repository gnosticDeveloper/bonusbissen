import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export default function OnboardingLayout({ children }: { children: ReactNode }) {
  return <main className="min-h-screen bg-background px-4 py-8 text-foreground sm:py-12 lg:py-5">
    <div className="mx-auto min-w-0 max-w-2xl lg:max-w-6xl">
      <Link
        href="/"
        className="flex w-fit items-center gap-2 rounded-full border border-border px-3.5 py-2 text-xs font-medium text-foreground transition-colors hover:border-primary hover:bg-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        <ArrowLeft className="size-3.5" aria-hidden="true" />
        Volver al inicio
      </Link>
      <div className="mt-8 lg:mt-5">{children}</div>
    </div>
  </main>;
}
