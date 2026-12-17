import { floorToMinor, formatMoney } from './money';
import { type Period, parsePeriod, periodAdjective, periodInDays, periodsPerYear } from './period';

/**
 * A plan is the app's view of a store product. Adapters translate RevenueCat
 * packages (or the demo catalog) into this shape so screens never touch SDK types.
 */
export interface Plan {
  id: string;
  productId: string;
  title: string;
  /** null for lifetime purchases */
  billingPeriod: Period | null;
  price: number;
  currency: string;
  /** Store-formatted price, preferred for display because it matches the receipt. */
  priceLabel: string;
  trial: Period | null;
}

export interface PlanInput {
  id: string;
  productId: string;
  title: string;
  billingPeriod: string | null;
  price: number;
  currency: string;
  priceLabel: string;
  /** Free trial length as ISO 8601, only when the user is eligible for it. */
  trialPeriod: string | null;
}

export function toPlan(input: PlanInput): Plan {
  return {
    id: input.id,
    productId: input.productId,
    title: input.title,
    billingPeriod: parsePeriod(input.billingPeriod),
    price: input.price,
    currency: input.currency,
    priceLabel: input.priceLabel,
    trial: parsePeriod(input.trialPeriod),
  };
}

export function yearlyCost(plan: Plan): number | null {
  if (!plan.billingPeriod) return null;
  return plan.price * periodsPerYear(plan.billingPeriod);
}

/** Price per week, rounded down so the badge never promises more than the receipt. */
export function weeklyPrice(plan: Plan): number | null {
  const yearly = yearlyCost(plan);
  if (yearly === null) return null;
  return floorToMinor(yearly / 52, plan.currency);
}

export function weeklyPriceLabel(plan: Plan, locale?: string): string | null {
  const weekly = weeklyPrice(plan);
  return weekly === null ? null : `${formatMoney(weekly, plan.currency, locale)}/week`;
}

/**
 * Savings of `plan` against the most expensive recurring plan in the list,
 * compared on yearly cost. Returns whole percent, rounded down, or null when
 * there is nothing meaningful to compare (mixed currencies, lifetime, <1%).
 */
export function savingsPercent(plan: Plan, all: readonly Plan[]): number | null {
  const own = yearlyCost(plan);
  if (own === null) return null;
  const comparable = all
    .filter((p) => p.currency === plan.currency && p.id !== plan.id)
    .map(yearlyCost)
    .filter((c): c is number => c !== null);
  if (comparable.length === 0) return null;
  const worst = Math.max(...comparable);
  if (worst <= own) return null;
  const percent = Math.floor(((worst - own) / worst) * 100);
  return percent >= 1 ? percent : null;
}

/** Annual first, then the longest trial, then the cheapest per year. */
export function defaultPlan(plans: readonly Plan[]): Plan | null {
  if (plans.length === 0) return null;
  const score = (p: Plan) => [
    p.billingPeriod?.unit === 'year' ? 1 : 0,
    p.trial ? periodInDays(p.trial) : 0,
    -(yearlyCost(p) ?? Number.POSITIVE_INFINITY),
  ];
  return [...plans].sort((a, b) => {
    const sa = score(a);
    const sb = score(b);
    for (let i = 0; i < sa.length; i++) {
      if (sa[i] !== sb[i]) return sb[i]! - sa[i]!;
    }
    return 0;
  })[0]!;
}

export function billingSuffix(plan: Plan): string {
  const period = plan.billingPeriod;
  if (!period) return 'once';
  if (period.count === 1)
    return `/${period.unit === 'month' ? 'mo' : period.unit === 'year' ? 'yr' : period.unit === 'week' ? 'wk' : 'day'}`;
  return `every ${period.count} ${period.unit}s`;
}

const CADENCE = { day: 'daily', week: 'weekly', month: 'monthly', year: 'yearly' } as const;

/** One line under the plan name. */
export function planSubtitle(plan: Plan): string {
  if (plan.trial) return `${periodInDays(plan.trial)}-day free trial, then ${plan.priceLabel}`;
  const period = plan.billingPeriod;
  if (!period) return 'Pay once, keep forever';
  if (period.count === 1) return `Billed ${CADENCE[period.unit]}`;
  return `Billed every ${period.count} ${period.unit}s`;
}

export function ctaLabel(plan: Plan | null): string {
  if (!plan) return 'Continue';
  if (plan.trial) return `Start ${periodAdjective(plan.trial)} free trial`;
  return plan.billingPeriod ? 'Subscribe' : 'Unlock for life';
}

/**
 * Renewal terms shown under the button. Both stores expect the price, the
 * billing period and how to cancel to be clear before purchase.
 */
export function renewalTerms(plan: Plan): string {
  if (!plan.billingPeriod) return `One-time purchase of ${plan.priceLabel}. No subscription.`;
  const every =
    plan.billingPeriod.count === 1
      ? plan.billingPeriod.unit
      : `${plan.billingPeriod.count} ${plan.billingPeriod.unit}s`;
  const lead = plan.trial
    ? `Free for ${periodInDays(plan.trial)} days, then ${plan.priceLabel} per ${every}.`
    : `${plan.priceLabel} per ${every}.`;
  return `${lead} Renews automatically until cancelled. Cancel anytime in your store account settings, at least 24 hours before renewal.`;
}
