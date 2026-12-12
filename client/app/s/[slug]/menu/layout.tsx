import { brandColorVars } from "@/lib/helpers/color";
import { getMenuStorefront } from "./actions";

/**
 * The public menu and its cart. Outside `(member-only)`: guests order without an account, so
 * there is no membership check, side menu or bottom nav here. Only the storefront color is set.
 */
export default async function MenuLayout({ children, params }: { children: React.ReactNode; params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const storefront = await getMenuStorefront(slug);

  return (
    <div style={brandColorVars(storefront.ok ? storefront.data.color : null)} className="min-h-svh overflow-x-clip bg-background text-foreground">
      <div className="mx-auto min-h-svh w-full max-w-107.5 sm:border-x sm:border-border">{children}</div>
    </div>
  );
}
