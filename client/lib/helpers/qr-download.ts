export type QrDownloadFormat = "png" | "svg";

/**
 * Downloads a QR made by `generateQRCode` (an SVG data URL). PNG is rasterized at 1024px on a
 * white background, so it prints sharp and stays scannable on dark surfaces. Browser-only.
 */
export async function downloadQrImage(svgDataUrl: string, fileName: string, format: QrDownloadFormat): Promise<void> {
  let objectUrl: string | null = null;
  try {
    let href = svgDataUrl;
    if (format === "png") {
      const image = new Image();
      image.src = svgDataUrl;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = 1024;
      canvas.height = 1024;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Canvas unavailable");
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
      if (!blob) throw new Error("PNG encoding failed");
      objectUrl = URL.createObjectURL(blob);
      href = objectUrl;
    }

    const link = document.createElement("a");
    link.href = href;
    link.download = `${fileName}.${format}`;
    document.body.appendChild(link);
    link.click();
    link.remove();
  } finally {
    if (objectUrl) {
      const url = objectUrl;
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  }
}
