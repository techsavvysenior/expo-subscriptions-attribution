/**
 * Pure translation between RevenueCat SDK objects and the app's domain types.
 * Kept apart from the SDK calls so it can be tested with plain fixtures.
 */
import type {
  CustomerInfo,
  PurchasesEntitlementInfo,
  PurchasesError,
  PurchasesPackage,
  PurchasesStoreProduct,
} from 'react-native-purchases';

import type { LifecycleEvent } from '@/domain/attribution';
import type { EntitlementSnapshot, Store } from '@/domain/entitlement';
import type { PlanInput } from '@/domain/plans';

import type { PurchaseFailureKind } from './types';

/** Error codes from PURCHASES_ERROR_CODE. Mirrored as strings so this file never loads native code. */
export const RC_ERROR = {
  PURCHASE_CANCELLED: '1',
  STORE_PROBLEM: '2',
  PURCHASE_NOT_ALLOWED: '3',
  PRODUCT_ALREADY_PURCHASED: '6',
  NETWORK: '10',
  INELIGIBLE: '18',
  PAYMENT_PENDING: '20',
} as const;

/**
 * The free trial a product offers, as ISO 8601, or null.
 *
 * iOS exposes it as a zero-price intro offer. Google Play exposes it as the
 * free phase of the default subscription option. `eligible` comes from
 * checkTrialOrIntroductoryPriceEligibility on iOS. Play only returns offers
 * the user is eligible for, so Android passes `undefined`.
 */
export function trialPeriodOf(product: PurchasesStoreProduct, eligible: boolean | undefined): string | null {
  if (eligible === false) return null;
  const freePhase = product.defaultOption?.freePhase;
  if (freePhase?.billingPeriod?.iso8601) return freePhase.billingPeriod.iso8601;
  const intro = product.introPrice;
  if (intro && intro.price === 0 && intro.period) return intro.period;
  return null;
}

export function packageToPlanInput(pkg: PurchasesPackage, eligible: boolean | undefined): PlanInput {
  const product = pkg.product;
  return {
    id: pkg.identifier,
    productId: product.identifier,
    title: product.title,
    billingPeriod: product.subscriptionPeriod,
    price: product.price,
    currency: product.currencyCode,
    priceLabel: product.priceString,
    trialPeriod: trialPeriodOf(product, eligible),
  };
}

const STORES: Partial<Record<string, Store>> = {
  APP_STORE: 'app_store',
  MAC_APP_STORE: 'app_store',
  PLAY_STORE: 'play_store',
  STRIPE: 'stripe',
  RC_BILLING: 'stripe',
  PROMOTIONAL: 'promotional',
  TEST_STORE: 'test',
};

export function entitlementToSnapshot(info: PurchasesEntitlementInfo): EntitlementSnapshot {
  return {
    isActive: info.isActive,
    productId: info.productIdentifier,
    periodType: info.periodType.toLowerCase() as EntitlementSnapshot['periodType'],
    willRenew: info.willRenew,
    expiresAt: info.expirationDateMillis ?? null,
    billingIssueAt: info.billingIssueDetectedAtMillis ?? null,
    refundedAt: null,
    store: STORES[info.store] ?? 'other',
    isSandbox: info.isSandbox,
  };
}

/**
 * The snapshot for one entitlement. An inactive entry is still returned so
 * the app can tell "expired" apart from "never subscribed".
 */
export function customerInfoToSnapshot(info: CustomerInfo, entitlementId: string): EntitlementSnapshot | null {
  const entry = info.entitlements.all[entitlementId];
  return entry ? entitlementToSnapshot(entry) : null;
}

export function lifecycleForPurchase(
  pkg: PurchasesPackage,
  transactionId: string,
  snapshot: EntitlementSnapshot | null,
): LifecycleEvent {
  const product = pkg.product;
  const base = {
    transactionId,
    productId: product.identifier,
    currency: product.currencyCode,
    price: product.price,
  };
  if (!product.subscriptionPeriod) return { kind: 'one_time_purchase', ...base };
  if (snapshot?.periodType === 'trial') return { kind: 'trial_started', ...base };
  return { kind: 'subscription_started', ...base };
}

export function failureKind(error: Pick<PurchasesError, 'code'>): PurchaseFailureKind {
  switch (String(error.code)) {
    case RC_ERROR.NETWORK:
      return 'network';
    case RC_ERROR.PURCHASE_NOT_ALLOWED:
      return 'not_allowed';
    case RC_ERROR.STORE_PROBLEM:
      return 'store';
    case RC_ERROR.PRODUCT_ALREADY_PURCHASED:
      return 'already_owned';
    case RC_ERROR.INELIGIBLE:
      return 'ineligible';
    default:
      return 'unknown';
  }
}

export function isPurchasesError(value: unknown): value is PurchasesError {
  return typeof value === 'object' && value !== null && 'code' in value && 'message' in value;
}
