"use client";

import { useEffect, useRef } from "react";
import { useModal } from "@/components/modal";
import { RewardClaimModal } from "@/components/modals/rewards/claim-reward-modal";
import { useToast } from "@/components/toast";
import type { RewardView } from "@/lib/demo/actions";
import { REWARD_PARAM } from "@/lib/helpers/reward-link";
import { formatNumber } from "@/lib/helpers/format";

/**
 * Opens the claim sheet of the reward named by `?recompensa=` (a reward tapped on /b or /descubrir),
 * then drops the parameter so a reload or a back/forward step doesn't open it again.
 */
export function OpenRewardFromUrl({ rewardId, rewards, storefrontId }: { rewardId: string; rewards: RewardView[]; storefrontId: string }) {
  const { open } = useModal();
  const notify = useToast();
  const handled = useRef(false);

  useEffect(() => {
    if (handled.current) return;
    handled.current = true;

    const url = new URL(window.location.href);
    url.searchParams.delete(REWARD_PARAM);
    // The App Router syncs native history calls into useSearchParams without refetching the page.
    window.history.replaceState(null, "", url);

    const reward = rewards.find((item) => item.id === rewardId);
    if (reward) {
      open(<RewardClaimModal reward={reward} storefrontId={storefrontId} />, {
        title: reward.title,
        description: `${formatNumber(reward.costPoints)} pts para canjear`,
      });
    } else notify("Esa recompensa ya no está disponible.", "info");
  }, [notify, open, rewardId, rewards, storefrontId]);

  return null;
}
