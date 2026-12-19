import { z } from "zod";
import { ErrorState } from "@/components/error-state";
import { parseTableParam } from "@/schemas/order";
import { resolveAssetUrl } from "@/lib/helpers/assets";
import { getMenuStorefront, getPublicMenu } from "./actions";
import { MenuView } from "./_components/menu-view";

export default async function MenuPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const [storefront, menu] = await Promise.all([getMenuStorefront(slug), getPublicMenu(slug)]);
  // `?table=N` comes from a table QR; `?order=<id>` is where Mercado Pago sends the customer back.
  // Neither is trusted: the table is re-validated by the backend, the order's status is read from it.
  const tableNumber = parseTableParam(query.table);
  const orderId = typeof query.order === "string" && z.uuid().safeParse(query.order).success ? query.order : null;

  if (!storefront.ok || !menu.ok) {
    return (
      <main className="flex flex-col gap-5 px-5 py-10">
        <h1 className="text-[28px] font-semibold leading-tight tracking-[-1px]">Menú</h1>
        <ErrorState title="No pudimos cargar el menú" description={!storefront.ok ? storefront.error : !menu.ok ? menu.error : undefined} />
      </main>
    );
  }

  const business = storefront.data;

  return (
    <MenuView
      menu={menu.data}
      scannedTable={tableNumber}
      returnedOrderId={orderId}
      storefront={{
        id: slug,
        name: business.name,
        orgName: business.orgName,
        color: business.color,
        logoUrl: business.orgLogoUrl ?? resolveAssetUrl(business.logoUrl),
        openStatus: business.openStatus,
      }}
    />
  );
}
