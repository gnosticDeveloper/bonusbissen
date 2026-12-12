import { ErrorState } from "@/components/error-state";
import { currentSession } from "@/lib/auth/session";
import { resolveAssetUrl } from "@/lib/helpers/assets";
import { getMenuStorefront, getPublicMenu } from "../actions";
import { CartView } from "../_components/cart-view";

export default async function CartPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  // The live menu is read again so the saved cart is checked against what can be ordered now.
  const [storefront, menu, session] = await Promise.all([getMenuStorefront(slug), getPublicMenu(slug), currentSession("customer")]);

  if (!storefront.ok || !menu.ok) {
    return (
      <main className="flex flex-col gap-5 px-5 py-10">
        <h1 className="text-[28px] font-semibold leading-tight tracking-[-1px]">Tu pedido</h1>
        <ErrorState title="No pudimos cargar tu pedido" description={!storefront.ok ? storefront.error : !menu.ok ? menu.error : undefined} />
      </main>
    );
  }

  const business = storefront.data;

  return (
    <CartView
      menu={menu.data}
      // Only changes the copy (points or not); ordering never requires a session.
      signedIn={session.status === "valid"}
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
