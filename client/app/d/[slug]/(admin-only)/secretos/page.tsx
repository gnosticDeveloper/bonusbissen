import { getSecrets } from "@/app/d/[slug]/(admin-only)/secretos/actions";
import CreateSecretButton from "@/components/create-secret-button";
import { EmptyState } from "@/components/empty-state";
import { ErrorState } from "@/components/error-state";
import { DeactivateSecretButton, SecretActionsMenu } from "@/components/modals/integrations/deactivate-secret-confirm-modal";
import { Badge } from "@/components/ui/badge";
import { formatDate, formatNumber } from "@/lib/helpers/format";
import { maskedSecret } from "@/lib/helpers/secret-hint";
import { cn } from "@/lib/helpers/utils";
import { ChevronDown, KeyRound } from "lucide-react";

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
        <ErrorState title="No pudimos cargar las claves secretas" description={result.error} />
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
          {/* Mobile: one collapsible card per key, so nothing clips or scrolls sideways. */}
          <ul className="flex flex-col gap-2 md:hidden" data-guide="secrets-table" aria-label="Claves secretas">
            {result.data.map((secret) => {
              const masked = maskedSecret(secret.secretHint);

              return (
                <li key={secret.id} className="relative">
                  <details className="group rounded-2xl border border-border bg-card">
                    <summary
                      className={cn(
                        "flex min-h-11 cursor-pointer list-none items-center gap-3 rounded-2xl p-4 transition-colors hover:bg-foreground/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary [&::-webkit-details-marker]:hidden",
                        secret.active && "pr-14",
                      )}
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block text-xs text-foreground/80">
                          Creada el <time dateTime={secret.createdAt}>{formatDate(secret.createdAt)}</time>
                        </span>
                        <span className="mt-0.5 block truncate text-base font-semibold leading-tight">{secret.name}</span>
                        <span className="mt-2 flex flex-wrap gap-1.5">
                          <Badge tone={secret.active ? "success" : "neutral"} className="text-[11px]">
                            {secret.active ? "Activo" : "Desactivado"}
                          </Badge>
                        </span>
                      </span>
                      <ChevronDown
                        className="size-4 shrink-0 text-foreground/80 transition-transform duration-200 group-open:rotate-180 motion-reduce:transition-none"
                        aria-hidden="true"
                      />
                    </summary>

                    <dl className="grid grid-cols-2 gap-x-4 gap-y-3 border-t border-border px-4 pb-4 pt-3 text-sm">
                      <div className="col-span-2 min-w-0">
                        <dt className="text-xs text-foreground/80">Secreto</dt>
                        <dd className="mt-0.5 break-all font-mono font-medium">
                          {masked ? (
                            <>
                              <span className="sr-only">Termina en </span>
                              {masked}
                            </>
                          ) : (
                            <span className="font-sans font-normal text-foreground/60">Sin datos (creada antes de guardar el final)</span>
                          )}
                        </dd>
                      </div>
                      <div className="min-w-0">
                        <dt className="text-xs text-foreground/80">Moneda</dt>
                        <dd className="mt-0.5">
                          <Badge tone="neutral" className="max-w-full break-all text-[11px]">
                            {secret.currency}
                          </Badge>
                        </dd>
                      </div>
                      <div className="min-w-0">
                        <dt className="text-xs text-foreground/80">Puntos por unidad</dt>
                        <dd className="mt-0.5 font-medium tabular-nums">{formatNumber(secret.pointsPerUnit)}</dd>
                      </div>
                      <div className="col-span-2 min-w-0">
                        <dt className="text-xs text-foreground/80">Proveedor</dt>
                        <dd className="mt-0.5 wrap-break-word">{secret.provider}</dd>
                      </div>
                    </dl>
                  </details>

                  {/* Outside the summary: a button inside it would also toggle the card. */}
                  {secret.active ? (
                    <div className="absolute right-2 top-2">
                      <SecretActionsMenu secret={secret} />
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>

          <div className="hidden overflow-hidden rounded-3xl border border-border bg-card md:block" data-guide="secrets-table">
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
                        <Badge tone={secret.active ? "success" : "neutral"} className="shrink-0 text-[11px]">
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
                      {/* Always render the cell so deactivated rows keep the same column count. */}
                      <td className="whitespace-nowrap px-5 py-4 text-foreground/80">
                        {secret.active ? <DeactivateSecretButton secret={secret} /> : null}
                      </td>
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
