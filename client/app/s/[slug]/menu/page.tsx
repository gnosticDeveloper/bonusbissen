import { ErrorState } from "@/components/error-state";
import { resolveAssetUrl } from "@/lib/helpers/assets";
import { getMenuStorefront, getPublicMenu } from "./actions";
import { MenuView } from "./_components/menu-view";

export default async function MenuPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [storefront, menu] = await Promise.all([getMenuStorefront(slug), getPublicMenu(slug)]);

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
