import type { BillingOrganization, BillingPlan } from "@/lib/demo/types";

type SubscriptionState = Pick<BillingOrganization, "mercadoPagoSubscriptionStatus" | "subscriptionEndsAt">;

/** Plans above the current one (matched by name, like production), lowest tier first. */
export function upgradePlans(plans: BillingPlan[], currentPlanName: string | null): BillingPlan[] {
  const current = plans.find((plan) => plan.name === currentPlanName);
  if (!current) return [];
  return plans.filter((plan) => plan.tier > current.tier).sort((a, b) => a.tier - b.tier);
}

/** A plan change only applies on a live, authorized subscription. */
export function canChangePlan(organization: SubscriptionState): boolean {
  return organization.mercadoPagoSubscriptionStatus === "authorized" && !organization.subscriptionEndsAt;
}

/** Anything not already terminal can still be cancelled. */
export function canCancelSubscription(organization: SubscriptionState): boolean {
  const status = organization.mercadoPagoSubscriptionStatus;
  return status !== null && status !== "cancelled" && status !== "finished" && !organization.subscriptionEndsAt;
}
