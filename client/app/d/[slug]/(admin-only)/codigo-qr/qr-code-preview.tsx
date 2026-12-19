"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import { Download, QrCode } from "lucide-react";
import { generateQRCode } from "@/lib/helpers/qr-code";
import { downloadQrImage } from "@/lib/helpers/qr-download";

type QRPreview = { url: string; image: string } | { error: string };

function buildQr(storefrontId: string, origin: string): QRPreview {
  const url = new URL(`/s/${encodeURIComponent(storefrontId)}/afiliarse`, origin).toString();
  try {
    return { url, image: generateQRCode(url) };
  } catch {
    return { error: "No pudimos generar el código QR para este local." };
  }
}

// The origin only exists in the browser; the server renders the loading message.
const subscribeToNothing = () => () => {};

export function QRCodePreview({ storefrontId }: { storefrontId: string }) {
  const origin = useSyncExternalStore(subscribeToNothing, () => window.location.origin, () => null);
  const currentQr = useMemo(() => (origin ? buildQr(storefrontId, origin) : null), [storefrontId, origin]);
  const [format, setFormat] = useState<"png" | "svg">("png");
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  async function handleDownload() {
    if (!currentQr || "error" in currentQr || downloading) return;
    setDownloading(true);
    setDownloadError(null);
    try {
      await downloadQrImage(currentQr.image, `bonusbissen-afiliarse-${storefrontId}`, format);
    } catch {
      setDownloadError("No pudimos descargar el código QR. Intentá de nuevo.");
    } finally {
      setDownloading(false);
    }
  }

  return (
    <section className="rounded-3xl border border-border bg-card p-5 shadow-sm sm:p-8" data-guide="qr-card">
      <div className="flex items-center gap-3">
        <span className="grid size-10 place-items-center rounded-2xl bg-primary/10 text-foreground">
          <QrCode className="size-5" aria-hidden="true" />
        </span>
        <div>
          <h2 className="text-base font-semibold">QR para compartir</h2>
          <p className="text-xs text-foreground/75">Escanealo para abrir la página de afiliación.</p>
        </div>
      </div>

      {currentQr && "error" in currentQr ? (
        <p role="alert" className="mt-7 text-sm text-foreground/75">{currentQr.error}</p>
      ) : currentQr ? (
        <div className="mt-7 flex flex-col items-center gap-5">
          <div className="w-full max-w-72 rounded-2xl border border-border bg-white p-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={currentQr.image} alt="Código QR de afiliación del local seleccionado" className="aspect-square w-full" />
          </div>
          <a href={currentQr.url} target="_blank" rel="noopener noreferrer" className="max-w-full break-all text-center text-xs text-foreground/75 underline underline-offset-4">
            {currentQr.url}
          </a>
          <div className="flex flex-wrap items-end justify-center gap-3">
            <label htmlFor="qr-format" className="flex flex-col gap-1.5 text-sm font-medium" data-guide="qr-format">
              Formato de descarga
              <select
                id="qr-format"
                value={format}
                onChange={(event) => setFormat(event.target.value as "png" | "svg")}
                className="rounded-xl border border-border bg-background px-3 py-2.5 text-foreground focus-visible:outline-2 focus-visible:outline-primary"
              >
                <option value="png">PNG</option>
                <option value="svg">SVG</option>
              </select>
            </label>
            <button
              type="button"
              disabled={downloading}
              onClick={() => void handleDownload()}
              className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-60"
            >
              <Download className="size-4" aria-hidden="true" />
              {downloading ? "Preparando descarga..." : "Descargar código QR"}
            </button>
          </div>
          {downloadError && <p role="alert" className="text-sm text-red-600">{downloadError}</p>}
        </div>
      ) : (
        <p role="status" className="mt-7 text-sm text-foreground/75">Generando código QR...</p>
      )}
    </section>
  );
}
