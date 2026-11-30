"use client";

import { useEffect, useRef } from "react";
import { useOpenRewardClaim } from "@/components/modals/rewards/claim-reward-modal";
import { useToast } from "@/components/toast";
import { REWARD_PARAM } from "@/lib/helpers/reward-link";
import type { Reward } from "@/lib/types/reward";

/**
 * Opens the claim sheet of the reward named by `?recompensa=` (a reward tapped on /b or /descubrir),
 * then drops the parameter so a reload or a back/forward step doesn't open it again.
 */
export function OpenRewardFromUrl({
  rewardId,
  rewards,
  points,
  pointLabel,
  brandColor,
}: {
  rewardId: string;
  /** `null` when the catalogue couldn't be read: the page already shows that error. */
  rewards: Reward[] | null;
  points: number | null;
  pointLabel: string;
  brandColor: string | null;
}) {
  const openClaim = useOpenRewardClaim({ points, pointLabel, brandColor });
  const notify = useToast();
  const handled = useRef(false);

  useEffect(() => {
    if (handled.current) return;
    handled.current = true;

    const url = new URL(window.location.href);
    url.searchParams.delete(REWARD_PARAM);
    // The App Router syncs native history calls into useSearchParams without refetching the page.
    window.history.replaceState(null, "", url);

    if (!rewards) return;
    const reward = rewards.find((item) => item.id === rewardId);
    if (reward) openClaim(reward);
    else notify("Esa recompensa ya no está disponible.", "info");
  }, [notify, openClaim, rewardId, rewards]);

  return null;
}
