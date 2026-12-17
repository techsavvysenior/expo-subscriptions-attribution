import { type EntitlementSnapshot, hasAccess, NO_ENTITLEMENT, resolveEntitlement, summarize } from '../entitlement';

const NOW = Date.UTC(2026, 11, 17, 15, 0, 0);
const DAY = 86_400_000;
const opts = { now: NOW, locale: 'en-US', timeZone: 'UTC' };

function snap(overrides: Partial<EntitlementSnapshot> = {}): EntitlementSnapshot {
  return {
    isActive: true,
    productId: 'cadence_pro_annual',
    periodType: 'normal',
    willRenew: true,
    expiresAt: NOW + 30 * DAY,
    billingIssueAt: null,
    refundedAt: null,
    store: 'app_store',
    isSandbox: false,
    ...overrides,
  };
}

describe('resolveEntitlement', () => {
  it('is none without a snapshot', () => {
    expect(resolveEntitlement(null, NOW)).toBe(NO_ENTITLEMENT);
  });

  it.each<[string, Partial<EntitlementSnapshot>, string]>([
    ['active renewing', {}, 'active'],
    ['trial', { periodType: 'trial' }, 'trial'],
    ['renewal turned off', { willRenew: false }, 'cancelled'],
    ['billing issue while active', { billingIssueAt: NOW - DAY }, 'grace'],
    ['inactive', { isActive: false }, 'expired'],
    ['active flag but past expiry', { expiresAt: NOW - 1 }, 'expired'],
    ['refunded', { refundedAt: NOW - DAY }, 'refunded'],
    ['lifetime', { expiresAt: null, willRenew: false }, 'active'],
  ])('%s → %s', (_label, overrides, status) => {
    expect(resolveEntitlement(snap(overrides), NOW).status).toBe(status);
  });

  it('puts a billing issue ahead of trial and cancelled', () => {
    const s = snap({ periodType: 'trial', willRenew: false, billingIssueAt: NOW });
    expect(resolveEntitlement(s, NOW).status).toBe('grace');
  });

  it('puts a refund ahead of everything', () => {
    const s = snap({ refundedAt: NOW, billingIssueAt: NOW });
    expect(resolveEntitlement(s, NOW).status).toBe('refunded');
  });
});

describe('hasAccess', () => {
  it.each([
    ['trial', true],
    ['active', true],
    ['cancelled', true],
    ['grace', true],
    ['expired', false],
    ['refunded', false],
    ['none', false],
  ] as const)('%s → %s', (status, expected) => {
    expect(hasAccess({ status, snapshot: null })).toBe(expected);
  });
});

describe('summarize', () => {
  it('tells a trial user when it converts', () => {
    const e = resolveEntitlement(snap({ periodType: 'trial', expiresAt: NOW + 5 * DAY }), NOW);
    expect(summarize(e, opts)).toEqual({
      title: 'Free trial',
      detail: 'Converts to Pro in 5 days, on Dec 22.',
      tone: 'positive',
      action: 'manage',
    });
  });

  it('rounds to whole days, so a fresh 7-day trial reads 7 days', () => {
    const e = resolveEntitlement(snap({ periodType: 'trial', expiresAt: NOW + 7 * DAY - 5_000 }), NOW);
    expect(summarize(e, opts).detail).toBe('Converts to Pro in 7 days, on Dec 24.');
  });

  it('says tomorrow on the last day', () => {
    const e = resolveEntitlement(snap({ periodType: 'trial', expiresAt: NOW + DAY / 2 }), NOW);
    expect(summarize(e, opts).detail).toBe('Converts to Pro tomorrow, on Dec 18.');
  });

  it('warns when a trial will not convert', () => {
    const e = resolveEntitlement(snap({ periodType: 'trial', willRenew: false, expiresAt: NOW + 2 * DAY }), NOW);
    expect(summarize(e, opts)).toMatchObject({ detail: 'Ends Dec 19. Renewal is off.', tone: 'attention' });
  });

  it('asks for a payment fix during grace', () => {
    const e = resolveEntitlement(snap({ billingIssueAt: NOW, expiresAt: NOW + 6 * DAY }), NOW);
    expect(summarize(e, opts)).toMatchObject({ tone: 'critical', action: 'fix_payment' });
    expect(summarize(e, opts).detail).toBe('Update your payment method by Dec 23 to keep Pro.');
  });

  it('offers resubscribe when renewal is off', () => {
    const e = resolveEntitlement(snap({ willRenew: false, expiresAt: NOW + 10 * DAY }), NOW);
    expect(summarize(e, opts)).toMatchObject({ detail: 'Access until Dec 27. Renewal is off.', action: 'resubscribe' });
  });

  it('describes lifetime access', () => {
    const e = resolveEntitlement(snap({ expiresAt: null, willRenew: false }), NOW);
    expect(summarize(e, opts).detail).toBe('Lifetime access.');
  });

  it('nudges free users to upgrade', () => {
    expect(summarize(NO_ENTITLEMENT, opts).action).toBe('upgrade');
  });
});
