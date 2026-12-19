"use client";

import { Check, Circle } from "lucide-react";
import { cn } from "@/lib/helpers/utils";
import { checkPassword, PASSWORD_RULES_SUMMARY, type PasswordCheck } from "@/lib/helpers/password";

/**
 * How new-password fields explain the rules. "live" lists each requirement and
 * marks it as met while the user types; "static" shows one helper sentence.
 * Switching this constant swaps every new-password field at once.
 */
const PASSWORD_HELP_MODE: "live" | "static" = "live";

/**
 * Help text for a new-password field. Point the input's `aria-describedby` at `id`.
 * Takes the derived checks rather than the password, so callers can keep the
 * value out of React state (see `PasswordInput`).
 */
export function PasswordHelp({ id, checks, className }: { id: string; checks: PasswordCheck[]; className?: string }) {
  if (PASSWORD_HELP_MODE === "static") {
    return (
      <p id={id} className={cn("text-xs text-foreground/80", className)}>
        {PASSWORD_RULES_SUMMARY}
      </p>
    );
  }
  return <PasswordRequirements id={id} checks={checks} className={className} />;
}

/** Checks for an empty value: every requirement pending. */
export const EMPTY_PASSWORD_CHECKS = checkPassword("");

function PasswordRequirements({ id, checks, className }: { id: string; checks: PasswordCheck[]; className?: string }) {
  const pending = checks.filter((check) => !check.met).length;
  // Any typed character meets at least one rule, so "some met" means "has typed".
  const touched = checks.some((check) => check.met);
  // Announces only when the count changes, not on every keystroke.
  const summary = !touched
    ? ""
    : pending === 0
      ? "La contraseña cumple todos los requisitos."
      : `Falta${pending === 1 ? "" : "n"} ${pending} requisito${pending === 1 ? "" : "s"}.`;

  return (
    <div className={className}>
      <p className="mb-1.5 text-xs text-foreground/80">La contraseña necesita:</p>
      <ul id={id} className="grid gap-1 text-xs sm:grid-cols-2">
        {checks.map((check) => (
          <li
            key={check.id}
            className={cn("flex items-center gap-1.5 transition-colors", check.met ? "text-foreground/55" : "text-foreground")}
          >
            {check.met ? (
              <Check aria-hidden="true" className="size-3.5 shrink-0 text-primary" />
            ) : (
              <Circle aria-hidden="true" className="size-3 shrink-0 text-foreground/50" />
            )}
            <span className={cn(check.met && "line-through decoration-foreground/30")}>{check.label}</span>
            <span className="sr-only">{check.met ? "(cumplido)" : "(pendiente)"}</span>
          </li>
        ))}
      </ul>
      <p className="sr-only" aria-live="polite">
        {summary}
      </p>
    </div>
  );
}
