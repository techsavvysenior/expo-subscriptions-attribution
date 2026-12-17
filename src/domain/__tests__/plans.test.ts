import { parsePeriod, periodInDays } from '../period';
import {
  type Plan,
  billingSuffix,
  ctaLabel,
  defaultPlan,
  planSubtitle,
  renewalTerms,
  savingsPercent,
  toPlan,
  weeklyPrice,
  weeklyPriceLabel,
} from '../plans';

const weekly = toPlan({
  id: '$rc_weekly',
  productId: 'cadence_pro_weekly',
  title: 'Weekly',
  billingPeriod: 'P1W',
  price: 4.99,
  currency: 'USD',
  priceLabel: '$4.99',
  trialPeriod: null,
});

const monthly = toPlan({
  id: '$rc_monthly',
  productId: 'cadence_pro_monthly',
  title: 'Monthly',
  billingPeriod: 'P1M',
  price: 9.99,
  currency: 'USD',
  priceLabel: '$9.99',
  trialPeriod: null,
});

const annual = toPlan({
  id: '$rc_annual',
  productId: 'cadence_pro_annual',
  title: 'Annual',
  billingPeriod: 'P1Y',
  price: 59.99,
  currency: 'USD',
  priceLabel: '$59.99',
  trialPeriod: 'P7D',
});

const lifetime = toPlan({
  id: '$rc_lifetime',
  productId: 'cadence_pro_lifetime',
  title: 'Lifetime',
  billingPeriod: null,
  price: 149.99,
  currency: 'USD',
  priceLabel: '$149.99',
  trialPeriod: null,
});

describe('parsePeriod', () => {
  it.each([
    ['P1W', { unit: 'week', count: 1 }],
    ['P1M', { unit: 'month', count: 1 }],
    ['P1Y', { unit: 'year', count: 1 }],
    ['P3D', { unit: 'day', count: 3 }],
    ['p6m', { unit: 'month', count: 6 }],
  ])('reads %s', (iso, expected) => {
    expect(parsePeriod(iso)).toEqual(expected);
  });

  it.each(['', 'P', 'P0D', 'P1H', 'PT1H', '1M', 'P1M2D'])('rejects %p', (iso) => {
    expect(parsePeriod(iso)).toBeNull();
  });

  it('measures trials in days', () => {
    expect(periodInDays(parsePeriod('P1W')!)).toBe(7);
    expect(periodInDays(parsePeriod('P3D')!)).toBe(3);
  });
});

describe('weekly price', () => {
  it('rounds down so the badge never beats the receipt', () => {
    // 59.99 / 52 = 1.1536...
    expect(weeklyPrice(annual)).toBe(1.15);
    expect(weeklyPriceLabel(annual)).toBe('$1.15/week');
  });

  it('is the price itself for weekly plans', () => {
    expect(weeklyPrice(weekly)).toBe(4.99);
  });

  it('has no weekly price for lifetime', () => {
    expect(weeklyPrice(lifetime)).toBeNull();
    expect(weeklyPriceLabel(lifetime)).toBeNull();
  });

  it('respects zero-decimal currencies', () => {
    const yen: Plan = { ...annual, price: 6000, currency: 'JPY', priceLabel: '¥6,000' };
    expect(weeklyPrice(yen)).toBe(115);
  });
});

describe('savingsPercent', () => {
  const all = [weekly, monthly, annual, lifetime];

  it('compares yearly cost against the most expensive recurring plan', () => {
    // weekly costs 259.48 a year, annual 59.99, so annual saves 76.88%
    expect(savingsPercent(annual, all)).toBe(76);
    expect(savingsPercent(monthly, all)).toBe(53);
  });

  it('has nothing to say about the most expensive plan', () => {
    expect(savingsPercent(weekly, all)).toBeNull();
  });

  it('ignores lifetime and other currencies', () => {
    expect(savingsPercent(lifetime, all)).toBeNull();
    const eur: Plan = { ...weekly, id: 'eur', currency: 'EUR' };
    expect(savingsPercent(annual, [annual, eur])).toBeNull();
  });
});

describe('defaultPlan', () => {
  it('prefers the annual plan', () => {
    expect(defaultPlan([weekly, monthly, annual])?.id).toBe('$rc_annual');
  });

  it('prefers a trial when there is no annual plan', () => {
    const trialMonthly: Plan = { ...monthly, trial: { unit: 'day', count: 3 } };
    expect(defaultPlan([weekly, trialMonthly])?.id).toBe('$rc_monthly');
  });

  it('returns null for an empty catalog', () => {
    expect(defaultPlan([])).toBeNull();
  });
});

describe('copy', () => {
  it('names the trial in the button', () => {
    expect(ctaLabel(annual)).toBe('Start 7-day free trial');
    expect(ctaLabel(monthly)).toBe('Subscribe');
    expect(ctaLabel(lifetime)).toBe('Unlock for life');
    expect(ctaLabel(null)).toBe('Continue');
  });

  it('describes each plan in one line', () => {
    expect(planSubtitle(annual)).toBe('7-day free trial, then $59.99');
    expect(planSubtitle(monthly)).toBe('Billed monthly');
    expect(planSubtitle(lifetime)).toBe('Pay once, keep forever');
    expect(planSubtitle({ ...monthly, billingPeriod: { unit: 'month', count: 3 } })).toBe('Billed every 3 months');
  });

  it('shows short billing suffixes', () => {
    expect(billingSuffix(monthly)).toBe('/mo');
    expect(billingSuffix(annual)).toBe('/yr');
    expect(billingSuffix(weekly)).toBe('/wk');
    expect(billingSuffix(lifetime)).toBe('once');
  });

  it('states price, period and cancellation before purchase', () => {
    expect(renewalTerms(annual)).toBe(
      'Free for 7 days, then $59.99 per year. Renews automatically until cancelled. Cancel anytime in your store account settings, at least 24 hours before renewal.',
    );
    expect(renewalTerms(lifetime)).toBe('One-time purchase of $149.99. No subscription.');
  });
});
