import { redirect } from "next/navigation";
import { getRewardPreview, getStorefrontDiscoverInfo } from "@/app/s/[slug]/afiliarse/actions";
import { getMembership } from "@/app/s/[slug]/actions";
import { AfiliarseView } from "@/components/afiliarse-view";
import { getSessionToken, verifySession } from "@/lib/auth/session";
import { parseRewardParam, rewardHref } from "@/lib/helpers/reward-link";

export default async function AfiliarsePage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ recompensa?: string | string[] }>;
}) {
  const { slug: storefrontId } = await params;
  // The reward tapped on /b or /descubrir, if the user came from one.
  const rewardId = parseRewardParam((await searchParams).recompensa);

  const session = await getSessionToken();
  let isLoggedIn = false;

  if (session) {
    if (!(await verifySession(session))) {
      // Hubo sesión real y venció: no lo tratamos como usuario nuevo.
      // Vuelve acá mismo después de loguearse.
      redirect(`/sign-in?returnTo=/s/${storefrontId}/afiliarse`);
    }

    isLoggedIn = true;
    const isMember = await getMembership(storefrontId);
    if (isMember) redirect(rewardId ? rewardHref(storefrontId, rewardId, true) : `/s/${storefrontId}/inicio`);
  }

  const [storefront, reward] = await Promise.all([
    getStorefrontDiscoverInfo(storefrontId),
    rewardId ? getRewardPreview(storefrontId, rewardId) : null,
  ]);

  return <AfiliarseView storefront={storefront} isLoggedIn={isLoggedIn} reward={reward} />;
}
