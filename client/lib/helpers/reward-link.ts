import { z } from "zod";

/** Query parameter that points a storefront page at one reward (e.g. `/s/{id}/recompensas?recompensa={rewardId}`). */
export const REWARD_PARAM = "recompensa";

const rewardIdSchema = z.uuid();

/** The reward id from a search param, or `null` when it is missing, repeated or not a UUID. */
export function parseRewardParam(value: string | string[] | undefined): string | null {
  if (typeof value !== "string") return null;
  return rewardIdSchema.safeParse(value).success ? value : null;
}

/**
 * Where a reward tapped outside its storefront leads: members go to the storefront's rewards
 * with that reward's claim sheet open; everyone else goes to join, with the reward as the reason.
 */
export function rewardHref(storefrontId: string, rewardId: string, isMember: boolean): string {
  const page = isMember ? "recompensas" : "afiliarse";
  return `/s/${storefrontId}/${page}?${REWARD_PARAM}=${encodeURIComponent(rewardId)}`;
}
