/** Query parameter that points a storefront page at one reward (e.g. `/s/recompensas?local={id}&recompensa={rewardId}`). */
export const REWARD_PARAM = "recompensa";

/** Demo ids are short slugs, not UUIDs: accept only that shape. */
const REWARD_ID = /^[\w-]{1,64}$/;

/** The reward id from a search param, or `null` when it is missing or malformed. */
export function parseRewardParam(value: string | null | undefined): string | null {
  return value && REWARD_ID.test(value) ? value : null;
}

/**
 * Where a reward tapped outside its storefront leads: members go to the storefront's rewards
 * with that reward's claim sheet open; everyone else goes to join, with the reward as the reason.
 */
export function rewardHref(storefrontId: string, rewardId: string, isMember: boolean): string {
  const page = isMember ? "recompensas" : "afiliarse";
  return `/s/${page}?local=${encodeURIComponent(storefrontId)}&${REWARD_PARAM}=${encodeURIComponent(rewardId)}`;
}
