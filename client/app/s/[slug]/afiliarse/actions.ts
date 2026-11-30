"use server";

import { ActionResult, publicRequest, request } from "@/lib/api";
import { StorefrontDiscoverInfo } from "@/lib/types/storefront";
import { Business } from "@/lib/types/business";
import { Reward } from "@/lib/types/reward";
import { parseRewardParam, rewardHref } from "@/lib/helpers/reward-link";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { cache } from "react";
import { getMembership } from "../actions";

export const getStorefrontDiscoverInfo = cache(async (storefrontId: string): Promise<StorefrontDiscoverInfo> => {
  const result = await publicRequest<StorefrontDiscoverInfo>(`/discover/storefronts/${storefrontId}`);
  if (!result.ok) throw new Error(result.error);
  return result.data;
});

/**
 * The reward a visitor tapped before joining, for the "sumate para canjear…" preview. It reads the
 * public discover card, which carries the same rewards the carousel showed; `null` when it is gone.
 */
export const getRewardPreview = cache(async (storefrontId: string, rewardId: string): Promise<Reward | null> => {
  const result = await publicRequest<Business>(`/discover/${storefrontId}/business`);
  if (!result.ok) return null;
  return result.data.rewards.find((reward) => reward.id === rewardId) ?? null;
});

/**
 * Joins the storefront's program. With `rewardId` (the reward that brought the user here) the
 * new member lands on that reward's claim sheet instead of the storefront home.
 */
export async function joinStorefront(storefrontId: string, rewardId?: string): Promise<ActionResult<void> | void> {
  // A server action takes any input: only a well-formed id goes into the redirect.
  const reward = parseRewardParam(rewardId);
  const destination = reward ? rewardHref(storefrontId, reward, true) : `/s/${storefrontId}/inicio`;

  let isMember: boolean;
  try {
    isMember = await getMembership(storefrontId);
  } catch {
    return { ok: false, error: "No pudimos verificar tu membresía. Intentá de nuevo." };
  }
  if (isMember) redirect(destination);

  const result = await request<void>(`/users/me/storefronts/${storefrontId}/point-programs`, { method: "POST" });
  if (!result.ok) return result;

  revalidatePath(`/s/${storefrontId}`);
  redirect(destination);
}
