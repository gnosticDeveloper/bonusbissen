"use client";

import { useId, useMemo, useState, useSyncExternalStore } from "react";
import { Download } from "lucide-react";
import { Spinner } from "@/components/spinner";
import { cn } from "@/lib/helpers/utils";
import { generateQRCode } from "@/lib/helpers/qr-code";
import { downloadQrImage, type QrDownloadFormat } from "@/lib/helpers/qr-download";
import { tableMenuUrl, tableQrFileName } from "@/lib/helpers/table-qr";
import type { StorefrontTable } from "@/lib/types/table";
import { MenuDialog } from "@/app/d/[slug]/menu/_components/menu-dialog";
import { FormAlert, HelpTip, fieldClass, menuButton } from "@/app/d/[slug]/menu/_components/menu-ui";

// The origin only exists in the browser.
const subscribeToNothing = () => () => {};

type Qr = { url: string; image: string } | { error: string };

function buildQr(origin: string, storefrontId: string, table: StorefrontTable): Qr {
  const url = tableMenuUrl(origin, storefrontId, table.number);
  try {
    return { url, image: generateQRCode(url) };
  } catch {
    return { error: "No pudimos generar el código QR de esta mesa." };
  }
}

export function TableQrDialog({ table, storefrontId, onClose }: { table: StorefrontTable | null; storefrontId: string; onClose: () => void }) {
  const origin = useSyncExternalStore(subscribeToNothing, () => window.location.origin, () => null);
  // Keep the last table on screen while the dialog closes.
  const [shown, setShown] = useState(table);
  const [format, setFormat] = useState<QrDownloadFormat>("png");
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (table && table !== shown) {
    setShown(table);
    setError(null);
  }
  const qr = useMemo(() => (origin && shown ? buildQr(origin, storefrontId, shown) : null), [origin, storefrontId, shown]);
  const formatId = useId();

  async function download() {
    if (!qr || "error" in qr || !shown || downloading) return;
    setDownloading(true);
    setError(null);
    try {
      await downloadQrImage(qr.image, tableQrFileName(shown.number, shown.name), format);
    } catch {
      setError("No pudimos descargar el código QR. Intentá de nuevo.");
    } finally {
      setDownloading(false);
    }
  }

  return (
    <MenuDialog
      open={Boolean(table)}
      onClose={onClose}
      size="sm"
      title={shown ? `QR de la mesa ${shown.number}` : "QR de la mesa"}
      description={shown ? `${shown.name}. Al escanearlo, el cliente abre el menú digital y su pedido queda asociado a esta mesa.` : undefined}
    >
      {qr && "error" in qr ? (
        <FormAlert message={qr.error} />
      ) : qr && shown ? (
        <div className="flex flex-col items-center gap-4">
          <figure className="w-full max-w-64">
            <div className="rounded-2xl border border-border bg-white p-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={qr.image} alt={`Código QR de la mesa ${shown.number}, ${shown.name}`} className="aspect-square w-full" />
            </div>
            <figcaption className="mt-2 text-center text-2xl font-bold tabular-nums tracking-tight">Mesa {shown.number}</figcaption>
          </figure>

          <div className="flex max-w-full items-center gap-1">
            <a href={qr.url} target="_blank" rel="noopener noreferrer" className="min-w-0 break-all text-center text-xs text-foreground/75 underline underline-offset-4">
              {qr.url}
            </a>
            <HelpTip label="Ayuda: qué abre este QR" align="end" side="top">
              El QR abre el menú de este local con el número de mesa. Si le cambiás el número a la mesa, este QR deja de corresponder: descargalo e
              imprimilo de nuevo.
            </HelpTip>
          </div>

          <div className="flex w-full flex-wrap items-end justify-center gap-2.5">
            <div>
              <div className="mb-1.5 flex items-center">
                <label htmlFor={formatId} className="text-sm font-semibold">
                  Formato
                </label>
                <HelpTip label="Ayuda: PNG o SVG" className="-my-3" side="top">
                  PNG es una imagen lista para imprimir o mandar por mensaje. SVG mantiene la nitidez a cualquier tamaño: es el que suelen pedir las
                  imprentas.
                </HelpTip>
              </div>
              <select
                id={formatId}
                value={format}
                onChange={(event) => setFormat(event.target.value as QrDownloadFormat)}
                className={cn(fieldClass, "w-28 appearance-auto")}
                disabled={downloading}
              >
                <option value="png">PNG</option>
                <option value="svg">SVG</option>
              </select>
            </div>
            <button type="button" className={menuButton.primary} onClick={() => void download()} disabled={downloading} aria-disabled={downloading}>
              {downloading ? <Spinner /> : <Download className="size-4" aria-hidden="true" />}
              {downloading ? "Preparando…" : "Descargar QR"}
            </button>
          </div>
          <FormAlert message={error} />
        </div>
      ) : (
        <p role="status" className="text-sm text-foreground/75">
          Generando código QR…
        </p>
      )}
    </MenuDialog>
  );
}
