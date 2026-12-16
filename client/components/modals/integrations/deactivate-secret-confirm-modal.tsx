"use client";

import { deactivateSecret } from "@/app/d/[slug]/(admin-only)/secretos/actions";
import { ActionsMenu } from "@/components/actions-menu";
import { useModal } from "@/components/modal";
import { Button } from "@/components/ui/button";
import { maskedSecret } from "@/lib/helpers/secret-hint";
import { IntegrationResponse } from "@/lib/types/integration";
import { Minus, TriangleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

export const DeactivateSecretButton = ({ secret }: { secret: IntegrationResponse }) => {
  const { open } = useModal();
  return (
    <Button
      variant="ghost"
      size="sm"
      aria-label={`Desactivar ${secret.name}`}
      onClick={() =>
        open(<DeactivateSecretConfirm secret={secret} />, {
          title: "Desactivar clave",
          description: "",
        })
      }
    >
      <Minus data-icon="inline-start" />
      Desactivar
    </Button>
  );
};

export default function DeactivateSecretConfirm({ secret }: { secret: IntegrationResponse }) {
  const router = useRouter();
  const { close, runWithStatus } = useModal();
  const [pending, setPending] = useState(false);
  const submitting = useRef(false);

  async function handleRemove() {
    if (submitting.current) return;
    submitting.current = true;
    setPending(true);

    const result = await runWithStatus(() => deactivateSecret(secret.id), {
      loading: { title: "Desactivando clave", description: `Estamos desactivando ${secret.name}.` },
      success: { title: "Listo", description: `${secret.name} fue desactivada.` },
      errorTitle: "No pudimos desactivar la clave.",
    });

    // `runWithStatus` replaced this content, so there is nothing to reset on failure.
    if (result.ok) router.refresh();
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-start gap-3 rounded-xl border border-red-500/30 bg-red-500/10 p-4">
        <TriangleAlert className="size-5 shrink-0 text-foreground" aria-hidden="true" />
        <p className="text-sm leading-relaxed">
          ¿Querés desactivar la clave <strong>{secret.name}</strong>
          {maskedSecret(secret.secretHint) ? (
            <>
              {" "}
              (termina en <span className="font-mono font-semibold">{maskedSecret(secret.secretHint)}</span>)
            </>
          ) : null}
          ? Esta acción no se puede revertir.
        </p>
      </div>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={close} disabled={pending}>
          Cancelar
        </Button>
        <Button type="button" variant="destructive" onClick={() => void handleRemove()} disabled={pending}>
          Confirmar
        </Button>
      </div>
    </div>
  );
}

/** Mobile card variant: the same deactivation, behind a "more actions" menu. */
export const SecretActionsMenu = ({ secret }: { secret: IntegrationResponse }) => {
  const { open } = useModal();
  return (
    <ActionsMenu
      label={`Acciones para ${secret.name}`}
      items={[
        {
          label: "Desactivar",
          icon: <Minus aria-hidden="true" />,
          destructive: true,
          onSelect: () =>
            open(<DeactivateSecretConfirm secret={secret} />, {
              title: "Desactivar clave",
              description: "",
            }),
        },
      ]}
    />
  );
};
