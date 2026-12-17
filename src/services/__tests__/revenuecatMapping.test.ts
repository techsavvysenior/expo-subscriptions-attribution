import type { PurchasesEntitlementInfo, PurchasesPackage, PurchasesStoreProduct } from 'react-native-purchases';

import {
  entitlementToSnapshot,
  failureKind,
  lifecycleForPurchase,
  packageToPlanInput,
  trialPeriodOf,
} from '../purchases/revenuecatMapping';

function product(overrides: Partial<PurchasesStoreProduct> = {}): PurchasesStoreProduct {
  return {
    identifier: 'cadence_pro_annual',
    title: 'Cadence Pro (Annual)',
    description: '',
    price: 59.99,
    priceString: '$59.99',
    currencyCode: 'USD',
    subscriptionPeriod: 'P1Y',
    introPrice: null,
    defaultOption: null,
    ...overrides,
  } as PurchasesStoreProduct;
}

function pkg(p: PurchasesStoreProduct): PurchasesPackage {
  return { identifier: '$rc_annual', product: p } as PurchasesPackage;
}

const iosTrial = {
  price: 0,
  priceString: '$0.00',
  cycles: 1,
  period: 'P1W',
  periodUnit: 'WEEK',
  periodNumberOfUnits: 1,
};

describe('trialPeriodOf', () => {
  it('reads an iOS free intro offer', () => {
    expect(trialPeriodOf(product({ introPrice: iosTrial }), true)).toBe('P1W');
  });

  it('hides it when the user already used a trial', () => {
    expect(trialPeriodOf(product({ introPrice: iosTrial }), false)).toBeNull();
  });

  it('does not mistake a paid intro price for a trial', () => {
    expect(trialPeriodOf(product({ introPrice: { ...iosTrial, price: 0.99 } }), true)).toBeNull();
  });

  it('reads the free phase of a Play subscription option', () => {
    const p = product({
      defaultOption: { freePhase: { billingPeriod: { iso8601: 'P3D' } } } as PurchasesStoreProduct['defaultOption'],
    });
    expect(trialPeriodOf(p, undefined)).toBe('P3D');
  });
});

describe('packageToPlanInput', () => {
  it('keeps the store-formatted price', () => {
    expect(packageToPlanInput(pkg(product({ introPrice: iosTrial })), true)).toEqual({
      id: '$rc_annual',
      productId: 'cadence_pro_annual',
      title: 'Cadence Pro (Annual)',
      billingPeriod: 'P1Y',
      price: 59.99,
      currency: 'USD',
      priceLabel: '$59.99',
      trialPeriod: 'P1W',
    });
  });
});

describe('entitlementToSnapshot', () => {
  it('maps RevenueCat fields onto the domain', () => {
    const info = {
      isActive: true,
      willRenew: false,
      periodType: 'TRIAL',
      productIdentifier: 'cadence_pro_annual',
      expirationDateMillis: 1_800_000_000_000,
      billingIssueDetectedAtMillis: null,
      store: 'PLAY_STORE',
      isSandbox: true,
    } as unknown as PurchasesEntitlementInfo;
    expect(entitlementToSnapshot(info)).toEqual({
      isActive: true,
      productId: 'cadence_pro_annual',
      periodType: 'trial',
      willRenew: false,
      expiresAt: 1_800_000_000_000,
      billingIssueAt: null,
      refundedAt: null,
      store: 'play_store',
      isSandbox: true,
    });
  });
});

describe('lifecycleForPurchase', () => {
  const trialSnap = { periodType: 'trial' } as Parameters<typeof lifecycleForPurchase>[2];

  it('calls a trial a trial', () => {
    expect(lifecycleForPurchase(pkg(product()), 'tx1', trialSnap).kind).toBe('trial_started');
  });

  it('calls a paid start a subscription', () => {
    expect(lifecycleForPurchase(pkg(product()), 'tx1', null).kind).toBe('subscription_started');
  });

  it('calls a non-subscription a one-time purchase', () => {
    expect(lifecycleForPurchase(pkg(product({ subscriptionPeriod: null })), 'tx1', null).kind).toBe(
      'one_time_purchase',
    );
  });
});

describe('failureKind', () => {
  it.each([
    ['10', 'network'],
    ['3', 'not_allowed'],
    ['2', 'store'],
    ['6', 'already_owned'],
    ['18', 'ineligible'],
    ['99', 'unknown'],
  ])('code %s → %s', (code, kind) => {
    expect(failureKind({ code } as never)).toBe(kind);
  });
});
