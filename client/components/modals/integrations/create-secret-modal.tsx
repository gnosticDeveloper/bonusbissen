"use client";

import { getStorefronts } from "@/app/d/[slug]/(admin-only)/mi-negocio/actions";
import { createSecret } from "@/app/d/[slug]/(admin-only)/secretos/actions";
import { useModal } from "@/components/modal";
import CreatedSecretModal from "@/components/modals/integrations/created-secret-modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { IntegrationCreateRequest } from "@/lib/types/integration";
import { Storefront } from "@/lib/types/storefront";
import { useRouter } from "next/navigation";
import { SubmitEvent, useEffect, useState } from "react";

export default function CreateSecretModal() {
  const { close, open, runWithStatus } = useModal();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [selectedStorefrontId, setSelectedStorefrontId] = useState<string | null>(null);
  const [storefronts, setStorefronts] = useState<Storefront[]>([]);

  useEffect(() => {
    getStorefronts().then((res) => {
      if (!res.ok) return;
      setStorefronts(res.data);
      const online = res.data.filter((sf) => sf.online);
      if (online.length === 1) setSelectedStorefrontId(online[0].id);
    });
  }, []);

  const handleSubmit = async (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.target);

    const rawPoints = formData.get("points")?.toString().trim() ?? "";
    const points = /^-?\d+$/.test(rawPoints) ? Number(rawPoints) : NaN;
    if (!Number.isSafeInteger(points) || Math.abs(points) > 2147483647) {
      setError("Ingresá una cantidad entera válida.");
      return;
    }
    if (!selectedStorefrontId) {
      setError("Elegí la tienda online a la que se asocia la clave.");
      return;
    }
    setError(null);
    const values: IntegrationCreateRequest = {
      name: formData.get("name")?.toString() ?? "",
      currency: formData.get("currency")?.toString() ?? "",
      pointsPerUnit: points.toString(),
      storefrontId: selectedStorefrontId,
    };

    const result = await runWithStatus(() => createSecret(values), {
      loading: {
        title: "Creando clave secreta",
        description: `Estamos agregando ${formData.get("name")?.toString() ?? ""} al sistema.`,
      },
      // Generic on purpose: the secret itself is shown by CreatedSecretModal, never in this header text.
      success: {
        title: "Clave secreta guardada con éxito.",
        description: "Un momento, te mostramos la clave.",
      },
      errorTitle: "No pudimos guardar la clave. Por favor intenta de nuevo.",
    });

    // `runWithStatus` replaced this content, so there is nothing to reset on failure.
    if (result.ok) {
      router.refresh();
      if (result.data.secret) {
        open(<CreatedSecretModal secret={result.data.secret} />, {
          title: "Clave secreta guardada con éxito.",
          description: "Copiala ahora y guardala en un lugar seguro: se muestra una sola vez.",
        });
      }
    }
  };

  return (
    <form onSubmit={handleSubmit} className="grid gap-5">
      <label className="grid gap-2">
        <span className="text-sm font-medium text-foreground">Nombre</span>
        <Input
          name="name"
          type="text"
          step="1"
          required
          className="h-11 rounded-xl border-border bg-background px-3.5 text-sm shadow-none placeholder:text-foreground/70 focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-foreground/70"
        />
      </label>

      <label className="grid gap-2">
        <span className="text-sm font-medium text-foreground">Puntos por unidad</span>
        <Input
          name="points"
          type="number"
          required
          placeholder="ej: 1, 0.1, 0.001, ..."
          className="resize-none rounded-xl border-border bg-background px-3.5 py-3 text-sm shadow-none placeholder:text-foreground/70 focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-foreground/70"
        />
      </label>

      <label className="grid gap-2">
        <span className="text-sm font-medium text-foreground">Moneda</span>
        <Input
          name="currency"
          required
          placeholder="ej: ARS, USD, EUR, ..."
          className="resize-none rounded-xl border-border bg-background px-3.5 py-3 text-sm shadow-none placeholder:text-foreground/70 focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-foreground/70"
        />
      </label>

      <label className="grid gap-2">
        <span className="text-sm font-medium text-foreground">Tienda</span>
        <ul className="w-full grid grid-cols-2 items-center justify-center py-2 gap-2">
          {storefronts
            .filter((sf) => sf.online)
            .map((sf) => {
              return (
                <li key={sf.id} onClick={() => setSelectedStorefrontId(sf.id)} className="cursor-pointer hover:brightness-105">
                  <p
                    className={`rounded-md transition-colors border-border bg-background px-2 py-2 text-sm shadow-none ${sf.id === selectedStorefrontId ? "bg-primary/10 text-primary border-primary" : null}`}
                  >
                    {sf.name}
                  </p>
                </li>
              );
            })}
        </ul>
      </label>

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex flex-col-reverse gap-2 border-t border-border pt-5 sm:flex-row sm:justify-end">
        <Button
          type="button"
          variant="outline"
          onClick={close}
          className="h-11 rounded-xl border-border bg-card text-sm text-foreground hover:bg-background"
        >
          Cancelar
        </Button>
        <Button
          type="submit"
          className="h-11 rounded-xl bg-primary text-sm font-semibold text-primary-foreground shadow-sm transition-transform hover:bg-primary/90 active:scale-[0.99] disabled:pointer-events-none disabled:opacity-60"
        >
          Confirmar
        </Button>
      </div>
    </form>
  );
}
