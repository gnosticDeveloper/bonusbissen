"use client";

import { useEffect, useRef, useState, type InputHTMLAttributes } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Input } from "@/components/ui/input";
import { EMPTY_PASSWORD_CHECKS, PasswordHelp } from "@/components/password-help";
import { cn } from "@/lib/helpers/utils";
import { checkPassword } from "@/schemas/user";

interface PasswordInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "id"> {
  id: string;
  /** Show the password rules below the field. Use for new passwords only, never on sign-in. */
  withRequirements?: boolean;
}

/**
 * Uncontrolled password input with a show/hide toggle. The value never enters
 * React state: only the derived requirement checks do. Inputs carry
 * `data-password` so forms can clear them whether they are currently shown as
 * text or not; submitting the form hides the value again and resets the checks.
 */
export function PasswordInput({ id, withRequirements = false, className, onChange, ...props }: PasswordInputProps) {
  const input = useRef<HTMLInputElement>(null);
  const [visible, setVisible] = useState(false);
  const [checks, setChecks] = useState(EMPTY_PASSWORD_CHECKS);
  const helpId = `${id}-help`;

  useEffect(() => {
    const form = input.current?.form;
    if (!form) return;
    const reset = () => {
      setVisible(false);
      setChecks(EMPTY_PASSWORD_CHECKS);
    };
    form.addEventListener("submit", reset);
    return () => form.removeEventListener("submit", reset);
  }, []);

  return (
    <>
      <div className="relative">
        <Input
          ref={input}
          id={id}
          type={visible ? "text" : "password"}
          data-password=""
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          aria-describedby={withRequirements ? helpId : undefined}
          className={cn("pr-11", className)}
          onChange={(event) => {
            if (withRequirements) setChecks(checkPassword(event.target.value));
            onChange?.(event);
          }}
          {...props}
        />
        <button
          type="button"
          onClick={() => setVisible((current) => !current)}
          aria-label={visible ? "Ocultar contraseña" : "Mostrar contraseña"}
          aria-controls={id}
          className="absolute inset-y-0 right-0 flex w-10 items-center justify-center rounded-r-lg text-foreground/75 transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground/70 disabled:opacity-50"
        >
          {visible ? <EyeOff aria-hidden="true" className="size-4" /> : <Eye aria-hidden="true" className="size-4" />}
        </button>
      </div>
      {withRequirements && <PasswordHelp id={helpId} checks={checks} />}
    </>
  );
}
