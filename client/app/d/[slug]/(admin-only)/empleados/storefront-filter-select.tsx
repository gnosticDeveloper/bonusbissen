"use client";

import { Store } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Spinner } from "@/components/spinner";

export type StorefrontFilterOption = { value: string; label: string; href: string };

/** Mobile replacement for the storefront filter pills: each option carries the href the server page built. */
export function StorefrontFilterSelect({ options, value }: { options: StorefrontFilterOption[]; value: string }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const handleChange = (next: string) => {
    const option = options.find((candidate) => candidate.value === next);
    if (option) startTransition(() => router.replace(option.href, { scroll: false }));
  };

  return (
    <label className="flex items-center gap-2 text-xs text-foreground/80" data-guide="staff-filter">
      <Store className="size-3.5 shrink-0" aria-hidden="true" />
      <span className="shrink-0">Filtrar por local</span>
      <select
        value={value}
        onChange={(event) => handleChange(event.target.value)}
        className="h-10 min-w-0 flex-1 rounded-lg border border-border bg-background px-3 text-sm text-foreground focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground/70"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      {isPending ? (
        <span role="status" aria-label="Filtrando">
          <Spinner />
        </span>
      ) : null}
    </label>
  );
}
