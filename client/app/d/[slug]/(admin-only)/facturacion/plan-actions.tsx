"use client";

import { useId, useRef, useState } from "react";
import { Check, Info, TriangleAlert } from "lucide-react";
import { useModal } from "@/components/modal";
import { Button } from "@/components/ui/button";
import type { BillingOrganization, BillingPlan } from "@/lib/billing";
import { billingDate, formatMoney } from "@/lib/helpers/format";
import { canCancelSubscription, canChangePlan, upgradePlans } from "@/lib/helpers/billing-plan";
import { cn } from "@/lib/helpers/utils";
import { cancelBillingSubscription, upgradeBillingPlan } from "./actions";

type PlanActionsProps = {
  organization: BillingOrganization;
  /** Null when the plan list could not be read: upgrades are then simply not offered. */
  plans: BillingPlan[] | null;
  onChanged: () => void;
};

export function PlanActions({ organization, plans, onChanged }: PlanActionsProps) {
  const { open } = useModal();
  const upgrades = plans ? upgradePlans(plans, organization.billingPlanName) : [];
  // Matched by name, exactly like `upgradePlans`: the organization contract exposes no plan ID.
  const current = plans?.find((plan) => plan.name === organization.billingPlanName) ?? null;
  const changeAllowed = canChangePlan(organization);
  const cancelAllowed = canCancelSubscription(organization);
  const hintId = useId();

  const hint = organization.subscriptionEndsAt
    ? null
    : !changeAllowed && upgrades.length > 0
      ? "Para mejorar el plan necesitás tener los cobros autorizados en Mercado Pago."
      : null;

  return (
    <div className="mt-auto flex flex-col gap-2 pt-5">
      {upgrades.length > 0 && (
        <Button
          size="lg"
          className="h-11 text-sm font-semibold"
          disabled={!changeAllowed}
          aria-describedby={hint ? hintId : undefined}
          onClick={() =>
            open(<UpgradePlanDialog organization={organization} current={current} upgrades={upgrades} onChanged={onChanged} />, {
              title: "Mejorar plan",
              description: "Compará los planes disponibles y elegí el que mejor se adapte a tu negocio.",
            })
          }
        >
          Mejorar plan
        </Button>
      )}
      {hint && <p id={hintId} className="text-xs text-foreground/70">{hint}</p>}
      {!organization.subscriptionEndsAt && (
        <Button
          variant="ghost"
          size="lg"
          className="h-10 text-red-600 hover:bg-red-500/10 dark:text-red-400"
          disabled={!cancelAllowed}
          onClick={() =>
            open(<CancelPlanConfirm organization={organization} onChanged={onChanged} />, {
              title: "Cancelar plan",
              description: "Dejás de pagar, pero conservás el acceso hasta el final del período ya pagado.",
            })
          }
        >
          Cancelar plan
        </Button>
      )}
    </div>
  );
}

type UpgradePlanDialogProps = {
  organization: BillingOrganization;
  /** The plan the organization is on, when it is still in the active list. */
  current: BillingPlan | null;
  upgrades: BillingPlan[];
  onChanged: () => void;
};

function UpgradePlanDialog({ organization, current, upgrades, onChanged }: UpgradePlanDialogProps) {
  const { close, runWithStatus } = useModal();
  const [selected, setSelected] = useState(upgrades[0]?.id ?? "");
  const submitting = useRef(false);
  const name = useId();
  const chosen = upgrades.find((item) => item.id === selected) ?? null;

  async function confirm() {
    if (submitting.current || !chosen) return;
    submitting.current = true;
    await runWithStatus(() => upgradeBillingPlan(organization.id, chosen.id), {
      loading: { title: "Cambiando de plan", description: "Estamos actualizando tu plan y el monto en Mercado Pago." },
      success: (data) => ({
        title: "Plan actualizado",
        description: `Tu plan ahora es ${data.billingPlanName ?? chosen.name}. El nuevo precio se cobra desde la próxima factura.`,
      }),
      errorTitle: "No pudimos cambiar el plan",
    });
    // Refresh either way: a lost response may still have changed the plan upstream.
    onChanged();
  }

  return (
    <div className="flex flex-col gap-5">
      {current && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-dashed border-border px-4 py-3 text-sm">
          <span className="flex min-w-0 flex-col">
            <span className="text-xs text-foreground/70">Plan actual</span>
            <span className="wrap-break-word font-semibold">{current.name}</span>
          </span>
          <span className="shrink-0 tabular-nums text-foreground/80">
            {formatMoney(current.price, current.currency)} <span className="text-foreground/60">/ mes</span>
          </span>
        </div>
      )}

      <fieldset className="flex min-w-0 flex-col gap-2.5">
        <legend className="mb-2.5 text-sm font-medium text-foreground/80">Elegí tu nuevo plan</legend>
        {upgrades.map((plan) => {
          const checked = selected === plan.id;
          // `upgradePlans` only offers plans in the current plan's currency, so the difference is comparable.
          const difference = current ? plan.price - current.price : null;
          return (
            <label
              key={plan.id}
              className={cn(
                "flex cursor-pointer items-start gap-3 rounded-2xl border p-4 transition-colors has-focus-visible:ring-3 has-focus-visible:ring-foreground/70 motion-reduce:transition-none",
                checked ? "border-primary bg-primary/10 shadow-sm" : "border-border hover:border-foreground/30 hover:bg-foreground/5",
              )}
            >
              <input
                type="radio"
                name={name}
                value={plan.id}
                checked={checked}
                onChange={() => setSelected(plan.id)}
                className="sr-only"
              />
              <span
                aria-hidden="true"
                className={cn(
                  "mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border transition-colors motion-reduce:transition-none",
                  checked ? "border-primary bg-primary text-primary-foreground" : "border-foreground/40",
                )}
              >
                {checked && <Check className="size-3.5" strokeWidth={3} />}
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                  <span className="wrap-break-word text-base font-semibold">{plan.name}</span>
                  <span className="tabular-nums">
                    <span className="text-lg font-semibold tracking-tight">{formatMoney(plan.price, plan.currency)}</span>{" "}
                    <span className="text-xs text-foreground/70">/ mes</span>
                  </span>
                </span>
                {difference !== null && (
                  <span className="text-xs text-foreground/70">
                    {formatMoney(difference, plan.currency)} más por mes que tu plan actual
                  </span>
                )}
              </span>
            </label>
          );
        })}
      </fieldset>

      {chosen && (
        <p className="flex gap-2.5 rounded-xl bg-foreground/5 p-3 text-xs leading-5 text-foreground/80">
          <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>
            {current ? (
              <>Pasás de <strong>{current.name}</strong> a <strong>{chosen.name}</strong>. </>
            ) : (
              <>Pasás al plan <strong>{chosen.name}</strong>. </>
            )}
            El nuevo precio, {formatMoney(chosen.price, chosen.currency)} por mes, se cobra desde la factura con vencimiento el{" "}
            {billingDate(organization.nextInvoiceDueAt)}.
          </span>
        </p>
      )}

      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="outline" size="lg" onClick={close}>Volver</Button>
        <Button size="lg" onClick={() => void confirm()} disabled={!chosen}>
          {chosen ? `Cambiar a ${chosen.name}` : "Cambiar de plan"}
        </Button>
      </div>
    </div>
  );
}

function CancelPlanConfirm({ organization, onChanged }: { organization: BillingOrganization; onChanged: () => void }) {
  const { close, runWithStatus } = useModal();
  const submitting = useRef(false);

  async function confirm() {
    if (submitting.current) return;
    submitting.current = true;
    await runWithStatus(() => cancelBillingSubscription(organization.id), {
      loading: { title: "Cancelando el plan", description: "Estamos cancelando los cobros en Mercado Pago." },
      success: (data) => ({
        title: "Plan cancelado",
        description: data.subscriptionEndsAt
          ? `No se emitirán más facturas. Podés seguir usando Bonus Bissen hasta el ${billingDate(data.subscriptionEndsAt)}.`
          : "Cancelamos los cobros en Mercado Pago. No se emitirán más facturas.",
      }),
      errorTitle: "No pudimos cancelar el plan",
    });
    // Refresh either way: a lost response may still have cancelled upstream.
    onChanged();
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-start gap-3 rounded-xl border border-red-500/30 bg-red-500/10 p-4">
        <TriangleAlert className="size-5 shrink-0 text-foreground" aria-hidden="true" />
        <div className="space-y-2 text-sm leading-relaxed">
          <p>
            ¿Querés cancelar el plan <strong>{organization.billingPlanName ?? "actual"}</strong>? Mercado Pago deja de cobrar y no se emiten más facturas.
          </p>
          <p>Tu equipo puede seguir usando todas las herramientas hasta que termine el período ya pagado. Las facturas pendientes siguen pudiendo pagarse.</p>
        </div>
      </div>
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="outline" size="lg" onClick={close}>Mantener mi plan</Button>
        <Button variant="destructive" size="lg" onClick={() => void confirm()}>Cancelar plan</Button>
      </div>
    </div>
  );
}
