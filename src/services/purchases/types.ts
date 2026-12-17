import type { LifecycleEvent } from '@/domain/attribution';
import type { EntitlementSnapshot } from '@/domain/entitlement';
import type { Plan } from '@/domain/plans';

/**
 * The only purchase surface the app knows about. RevenueCat sits behind it in
 * production and an in-memory store in previews and tests, so screens and the
 * controller never import a store SDK.
 */
export interface PurchasesService {
  readonly kind: 'revenuecat' | 'demo';
  getPlans(): Promise<Plan[]>;
  getEntitlement(): Promise<EntitlementSnapshot | null>;
  purchase(planId: string): Promise<PurchaseOutcome>;
  restore(): Promise<RestoreOutcome>;
  /** Fires when the store reports a change the app did not start (renewal, refund, Ask to Buy approval). */
  onEntitlementChange(listener: (snapshot: EntitlementSnapshot | null) => void): () => void;
  /** Opens the platform's own subscription management screen. */
  manageSubscriptions(): Promise<void>;
  /** Hands the ad-network identifiers to the purchase backend so server events can be attributed. */
  setAttributionIdentifiers(ids: AttributionIdentifiers): Promise<void>;
}

export interface AttributionIdentifiers {
  /** Meta's install id from the App Events SDK. */
  fbAnonId: string | null;
  /** IDFA or advertising ID may be read, because the user allowed it. */
  collectDeviceIdentifiers: boolean;
}

export type PurchaseFailureKind = 'network' | 'not_allowed' | 'store' | 'already_owned' | 'ineligible' | 'unknown';

export type PurchaseOutcome =
  | { status: 'purchased'; snapshot: EntitlementSnapshot | null; event: LifecycleEvent }
  | { status: 'cancelled' }
  /** Ask to Buy, or a slow payment method. The listener reports the result later. */
  | { status: 'pending' }
  | { status: 'failed'; kind: PurchaseFailureKind; message: string };

export type RestoreOutcome =
  | { status: 'restored'; snapshot: EntitlementSnapshot }
  | { status: 'nothing_to_restore' }
  | { status: 'failed'; kind: PurchaseFailureKind; message: string };
