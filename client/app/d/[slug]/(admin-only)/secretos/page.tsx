import { getSecrets } from "@/app/d/[slug]/(admin-only)/secretos/actions";
import CreateSecretButton from "@/components/create-secret-button";
import { EmptyState } from "@/components/empty-state";
import { ErrorState } from "@/components/error-state";
import { DeactivateSecretButton } from "@/components/modals/integrations/deactivate-secret-confirm-modal";
import { Badge } from "@/components/ui/badge";
import { formatDate, formatNumber } from "@/lib/helpers/format";
import { maskedSecret } from "@/lib/helpers/secret-hint";
import { KeyRound } from "lucide-react";

export default async function SecretosPage() {
  const result = await getSecrets();

  const header = () => (
    <header className="max-w-2xl">
      <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-foreground">Gestión</p>
      <h1 className="text-3xl font-semibold tracking-tighter sm:text-4xl">Secretos</h1>
      <p className="mt-2 text-sm leading-6 text-foreground/80">Gestiona las claves secretas para integrar con servicios de terceros.</p>
    </header>
  );

  if (!result.ok) {
    return (
      <main className="mx-auto flex min-h-0 w-full flex-col gap-5 text-foreground">
        {header()}
        <ErrorState title="No pudimos cargar el equipo" description={result.error} />
      </main>
    );
  }

  return (
    <main className="mx-auto flex min-h-0 w-full flex-col gap-5 text-foreground">
      <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        {header()}

        {result ? <CreateSecretButton /> : null}
      </div>
      {result.data.length === 0 ? (
        <>
          <EmptyState
            icon={KeyRound}
            title="No encontramos ningún secreto para mostrar."
            description="Podés crear uno nuevo haciendo click en el botón 'Crear nueva clave secreta'"
          />
        </>
      ) : (
        <>
          <div className="overflow-hidden rounded-3xl border border-border bg-card" data-guide="secrets-table">
            <div className="overflow-x-auto">
              <table className="w-full min-w-240 text-left text-sm">
                <thead className="border-b border-border bg-background/60 text-xs text-foreground/80">
                  <tr>
                    <th scope="col" className="px-4 py-3 font-semibold">
                      Nombre
                    </th>
                    <th scope="col" className="px-4 py-3 font-semibold">
                      Estado
                    </th>
                    <th scope="col" className="px-4 py-3 font-semibold">
                      Secreto
                    </th>
                    <th scope="col" className="px-4 py-3 font-semibold">
                      Fecha de creación
                    </th>
                    <th scope="col" className="px-4 py-3 font-semibold">
                      Moneda
                    </th>
                    <th scope="col" className="px-4 py-3 font-semibold">
                      Puntos por unidad
                    </th>
                    <th scope="col" className="px-4 py-3 font-semibold">
                      Proveedor
                    </th>
                    <th scope="col" className="px-4 py-3 text-right font-semibold">
                      <span className="sr-only">Acciones</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {result.data.map((secret) => (
                    <tr key={secret.id} className="transition-colors hover:bg-primary/5">
                      <th scope="row" className="max-w-56 px-5 py-4 font-normal block truncate">
                        {secret.name}
                      </th>
                      <td className="px-4 py-4">
                        <Badge tone="warning" className="shrink-0 text-[11px]">
                          {secret.active ? "Activo" : "Desactivado"}
                        </Badge>
                      </td>
                      <td className="whitespace-nowrap px-4 py-4 font-mono font-medium">
                        {maskedSecret(secret.secretHint) ? (
                          <>
                            <span className="sr-only">Termina en </span>
                            {maskedSecret(secret.secretHint)}
                          </>
                        ) : (
                          <span className="font-sans font-normal text-foreground/60" title="Creada antes de que se guardara el final del secreto">
                            —
                          </span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-5 py-4 text-foreground/80">
                        <time dateTime={secret.createdAt}>{formatDate(secret.createdAt)}</time>
                      </td>
                      <td className="px-4 py-4">
                        <Badge tone="neutral" className="shrink-0 text-[11px]">
                          {secret.currency}
                        </Badge>
                      </td>
                      <td className="whitespace-nowrap px-4 py-4 text-foreground/80">{formatNumber(secret.pointsPerUnit)}</td>
                      <td className="whitespace-nowrap px-4 py-4 text-foreground/80">{secret.provider}</td>
                      {secret.active ? (
                        <td className="whitespace-nowrap px-5 py-4 text-foreground/80">
                          <DeactivateSecretButton secret={secret} />
                        </td>
                      ) : null}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </main>
  );
}
