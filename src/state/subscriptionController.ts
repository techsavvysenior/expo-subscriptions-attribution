import {
  type Entitlement,
  type EntitlementSnapshot,
  hasAccess,
  NO_ENTITLEMENT,
  resolveEntitlement,
} from '@/domain/entitlement';
import { defaultPlan, type Plan } from '@/domain/plans';
import type { LifecycleEvent } from '@/domain/attribution';
import type { PurchaseFailureKind, PurchasesService } from '@/services/purchases/types';

export type Notice =
  | { kind: 'success'; title: string; message: string }
  | { kind: 'info'; title: string; message: string }
  | { kind: 'error'; title: string; message: string };

export interface SubscriptionState {
  phase: 'loading' | 'ready' | 'error';
  plans: Plan[];
  selectedPlanId: string | null;
  entitlement: Entitlement;
  busy: null | 'purchase' | 'restore';
  notice: Notice | null;
  loadError: string | null;
}

export const INITIAL_STATE: SubscriptionState = {
  phase: 'loading',
  plans: [],
  selectedPlanId: null,
  entitlement: NO_ENTITLEMENT,
  busy: null,
  notice: null,
  loadError: null,
};

const FAILURE_COPY: Record<PurchaseFailureKind, string> = {
  network: 'You appear to be offline. Check your connection and try again.',
  not_allowed: 'Purchases are turned off on this device. This is often set in Screen Time.',
  store: 'The store could not finish this purchase. Please try again in a moment.',
  already_owned: 'You already own this. Tap Restore purchases to bring it back.',
  ineligible: 'This offer is not available for your account.',
  unknown: 'Something went wrong. Please try again.',
};

export interface SubscriptionDeps {
  purchases: PurchasesService;
  onPurchase?: (event: LifecycleEvent) => Promise<unknown>;
  now?: () => number;
}

/**
 * Paywall and entitlement state, as a plain external store.
 *
 * Screens read it through useSyncExternalStore. Keeping it outside React
 * means a purchase that resolves after the paywall closed still lands, and
 * the whole flow can be tested without rendering anything.
 */
export class SubscriptionController {
  private state: SubscriptionState = INITIAL_STATE;
  private readonly listeners = new Set<() => void>();
  private unlisten: (() => void) | null = null;
  private readonly now: () => number;

  constructor(private readonly deps: SubscriptionDeps) {
    this.now = deps.now ?? Date.now;
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getState = () => this.state;

  private set(patch: Partial<SubscriptionState>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((l) => l());
  }

  private apply(snapshot: EntitlementSnapshot | null) {
    this.set({ entitlement: resolveEntitlement(snapshot, this.now()) });
  }

  async load(): Promise<void> {
    this.set({ phase: 'loading', loadError: null });
    this.unlisten ??= this.deps.purchases.onEntitlementChange((snapshot) => {
      const hadAccess = hasAccess(this.state.entitlement);
      this.apply(snapshot);
      // An Ask to Buy approval arrives here, not from purchase().
      if (!hadAccess && hasAccess(this.state.entitlement) && this.state.busy === null) {
        this.set({ notice: { kind: 'success', title: 'You are on Pro', message: 'Your purchase was approved.' } });
      }
    });
    try {
      const [plans, snapshot] = await Promise.all([
        this.deps.purchases.getPlans(),
        this.deps.purchases.getEntitlement(),
      ]);
      const keep = plans.some((p) => p.id === this.state.selectedPlanId);
      this.set({
        phase: 'ready',
        plans,
        selectedPlanId: keep ? this.state.selectedPlanId : (defaultPlan(plans)?.id ?? null),
      });
      this.apply(snapshot);
    } catch (error) {
      this.set({
        phase: 'error',
        loadError: error instanceof Error ? error.message : 'Could not load plans.',
      });
    }
  }

  select(planId: string) {
    if (this.state.busy) return;
    if (this.state.plans.some((p) => p.id === planId)) this.set({ selectedPlanId: planId });
  }

  selectedPlan(): Plan | null {
    return this.state.plans.find((p) => p.id === this.state.selectedPlanId) ?? null;
  }

  /** Resolves to true when the user now has access. */
  async purchase(): Promise<boolean> {
    const plan = this.selectedPlan();
    if (!plan || this.state.busy) return false;
    this.set({ busy: 'purchase', notice: null });
    try {
      const outcome = await this.deps.purchases.purchase(plan.id);
      switch (outcome.status) {
        case 'purchased': {
          this.apply(outcome.snapshot);
          const trial = this.state.entitlement.status === 'trial';
          this.set({
            notice: {
              kind: 'success',
              title: trial ? 'Your trial has started' : 'Welcome to Pro',
              message: 'Every routine is unlocked.',
            },
          });
          // Attribution must never break a purchase that already succeeded.
          await this.deps.onPurchase?.(outcome.event).catch(() => undefined);
          return true;
        }
        case 'cancelled':
          return false;
        case 'pending':
          this.set({
            notice: {
              kind: 'info',
              title: 'Waiting for approval',
              message: 'Pro unlocks as soon as the purchase is approved. You can keep using the app.',
            },
          });
          return false;
        case 'failed':
          this.set({ notice: { kind: 'error', title: 'Purchase not completed', message: FAILURE_COPY[outcome.kind] } });
          return false;
      }
    } finally {
      this.set({ busy: null });
    }
  }

  async restore(): Promise<boolean> {
    if (this.state.busy) return false;
    this.set({ busy: 'restore', notice: null });
    try {
      const outcome = await this.deps.purchases.restore();
      switch (outcome.status) {
        case 'restored':
          this.apply(outcome.snapshot);
          this.set({
            notice: { kind: 'success', title: 'Purchases restored', message: 'Pro is active on this device.' },
          });
          return true;
        case 'nothing_to_restore':
          this.set({
            notice: {
              kind: 'info',
              title: 'Nothing to restore',
              message: 'No active purchase was found for this store account.',
            },
          });
          return false;
        case 'failed':
          this.set({ notice: { kind: 'error', title: 'Restore failed', message: FAILURE_COPY[outcome.kind] } });
          return false;
      }
    } finally {
      this.set({ busy: null });
    }
  }

  manage(): Promise<void> {
    return this.deps.purchases.manageSubscriptions();
  }

  dismissNotice() {
    if (this.state.notice) this.set({ notice: null });
  }

  dispose() {
    this.unlisten?.();
    this.unlisten = null;
    this.listeners.clear();
  }
}
