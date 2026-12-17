/**
 * An in-memory store with the same contract as RevenueCat.
 *
 * Used on web, in previews without API keys, and in tests. The scenario can be
 * switched at runtime from Settings, so every branch of the paywall (cancel,
 * failure, Ask to Buy, restore) can be walked through without a sandbox account.
 */
import type { EntitlementSnapshot } from '@/domain/entitlement';
import { type Plan, type PlanInput, toPlan } from '@/domain/plans';
import { periodInDays, parsePeriod } from '@/domain/period';

import type { PurchaseOutcome, PurchasesService, RestoreOutcome } from './types';

export type DemoScenario = 'success' | 'cancel' | 'fail' | 'pending';

export const DEMO_CATALOG: readonly PlanInput[] = [
  {
    id: '$rc_annual',
    productId: 'cadence_pro_annual',
    title: 'Annual',
    billingPeriod: 'P1Y',
    price: 59.99,
    currency: 'USD',
    priceLabel: '$59.99',
    trialPeriod: 'P7D',
  },
  {
    id: '$rc_monthly',
    productId: 'cadence_pro_monthly',
    title: 'Monthly',
    billingPeriod: 'P1M',
    price: 12.99,
    currency: 'USD',
    priceLabel: '$12.99',
    trialPeriod: null,
  },
  {
    id: '$rc_lifetime',
    productId: 'cadence_pro_lifetime',
    title: 'Lifetime',
    billingPeriod: null,
    price: 149.99,
    currency: 'USD',
    priceLabel: '$149.99',
    trialPeriod: null,
  },
];

const DAY = 86_400_000;

export interface DemoPurchasesService extends PurchasesService {
  setScenario(scenario: DemoScenario): void;
  getScenario(): DemoScenario;
  /** Simulates the store approving a pending purchase, as Ask to Buy does. */
  approvePending(): void;
  /** Simulates a server-side change such as a refund or a billing problem. */
  pushSnapshot(snapshot: EntitlementSnapshot | null): void;
}

export function isDemoService(service: PurchasesService): service is DemoPurchasesService {
  return service.kind === 'demo' && 'setScenario' in service;
}

export interface DemoOptions {
  now?: () => number;
  latencyMs?: number;
  initial?: EntitlementSnapshot | null;
  scenario?: DemoScenario;
}

export function createDemoPurchasesService(options: DemoOptions = {}): DemoPurchasesService {
  const now = options.now ?? Date.now;
  const latency = options.latencyMs ?? 450;
  let scenario: DemoScenario = options.scenario ?? 'success';
  let snapshot: EntitlementSnapshot | null = options.initial ?? null;
  let trialUsed = snapshot !== null;
  let pending: PlanInput | null = null;
  let txCounter = 0;
  const listeners = new Set<(s: EntitlementSnapshot | null) => void>();

  const wait = () => new Promise<void>((resolve) => setTimeout(resolve, latency));
  const emit = () => listeners.forEach((l) => l(snapshot));

  function grant(input: PlanInput): EntitlementSnapshot {
    const trial = !trialUsed && input.trialPeriod ? parsePeriod(input.trialPeriod) : null;
    const period = parsePeriod(input.billingPeriod);
    const length = trial ? periodInDays(trial) : period ? periodInDays(period) : null;
    trialUsed = trialUsed || Boolean(input.billingPeriod);
    return {
      isActive: true,
      productId: input.productId,
      periodType: trial ? 'trial' : 'normal',
      willRenew: Boolean(period),
      expiresAt: length === null ? null : now() + length * DAY,
      billingIssueAt: null,
      refundedAt: null,
      store: 'test',
      isSandbox: true,
    };
  }

  function find(planId: string) {
    return DEMO_CATALOG.find((p) => p.id === planId);
  }

  return {
    kind: 'demo',

    async getPlans(): Promise<Plan[]> {
      await wait();
      return DEMO_CATALOG.map((p) => toPlan({ ...p, trialPeriod: trialUsed ? null : p.trialPeriod }));
    },

    async getEntitlement() {
      return snapshot;
    },

    async purchase(planId: string): Promise<PurchaseOutcome> {
      const input = find(planId);
      if (!input) return { status: 'failed', kind: 'unknown', message: 'That plan is no longer available.' };
      await wait();
      switch (scenario) {
        case 'cancel':
          return { status: 'cancelled' };
        case 'fail':
          return { status: 'failed', kind: 'store', message: 'The store could not complete the payment.' };
        case 'pending':
          pending = input;
          return { status: 'pending' };
        case 'success': {
          snapshot = grant(input);
          const transactionId = `demo-${now()}-${++txCounter}`;
          const base = { transactionId, productId: input.productId, currency: input.currency, price: input.price };
          const event = !input.billingPeriod
            ? ({ kind: 'one_time_purchase', ...base } as const)
            : snapshot.periodType === 'trial'
              ? ({ kind: 'trial_started', ...base } as const)
              : ({ kind: 'subscription_started', ...base } as const);
          return { status: 'purchased', snapshot, event };
        }
      }
    },

    async restore(): Promise<RestoreOutcome> {
      await wait();
      if (scenario === 'fail') return { status: 'failed', kind: 'network', message: 'Could not reach the store.' };
      return snapshot?.isActive ? { status: 'restored', snapshot } : { status: 'nothing_to_restore' };
    },

    onEntitlementChange(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    async manageSubscriptions() {
      // There is no store sheet in the demo. Turning renewal off is the closest thing.
      if (snapshot?.isActive && snapshot.willRenew) {
        snapshot = { ...snapshot, willRenew: false };
        emit();
      }
    },

    async setAttributionIdentifiers() {},

    setScenario(next) {
      scenario = next;
    },

    getScenario() {
      return scenario;
    },

    approvePending() {
      if (!pending) return;
      snapshot = grant(pending);
      pending = null;
      emit();
    },

    pushSnapshot(next) {
      snapshot = next;
      emit();
    },
  };
}
