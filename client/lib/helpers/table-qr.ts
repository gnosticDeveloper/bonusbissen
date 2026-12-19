/**
 * What a table QR opens: the storefront's public menu with `?table=<number>`, the parameter the
 * backend documents for table QRs (migration `24.3__storefront_tables.sql`). The order then records
 * that number. The QR carries the number, not the table id: changing a table's number means
 * printing its QR again.
 */
export function tableMenuUrl(origin: string, storefrontId: string, tableNumber: number): string {
  const url = new URL(`/s/${encodeURIComponent(storefrontId)}/menu`, origin);
  url.searchParams.set("table", String(tableNumber));
  return url.toString();
}

/** File name without extension, e.g. `mesa-12-terraza`. */
export function tableQrFileName(tableNumber: number, name: string): string {
  const slug = name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return slug ? `mesa-${tableNumber}-${slug}` : `mesa-${tableNumber}`;
}

/** Pending orders per table number, from a list of orders. Orders without a table are skipped. */
export function countByTable(orders: { tableNumber?: number | null }[]): Record<number, number> {
  const counts: Record<number, number> = {};
  for (const order of orders) {
    if (order.tableNumber == null) continue;
    counts[order.tableNumber] = (counts[order.tableNumber] ?? 0) + 1;
  }
  return counts;
}
