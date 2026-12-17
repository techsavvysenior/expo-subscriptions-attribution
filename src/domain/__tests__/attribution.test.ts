import { eventIdFor, type LifecycleEvent, SentEventLedger, toMetaEvent } from '../attribution';

const tracked = { advertiserTrackingEnabled: true, mayCollectAdvertisingId: true };
const untracked = { advertiserTrackingEnabled: false, mayCollectAdvertisingId: false };

const base = { transactionId: '2000000812345678', productId: 'cadence_pro_annual', currency: 'usd', price: 59.99 };

describe('toMetaEvent', () => {
  it.each<[LifecycleEvent['kind'], string | null]>([
    ['trial_started', 'StartTrial'],
    ['trial_converted', 'Subscribe'],
    ['subscription_started', 'Subscribe'],
    ['renewal', 'Subscribe'],
    ['one_time_purchase', 'fb_mobile_purchase'],
    ['refund', null],
  ])('%s → %s', (kind, name) => {
    expect(toMetaEvent({ kind, ...base }, tracked)?.name ?? null).toBe(name);
  });

  it('reports a trial start at zero value', () => {
    expect(toMetaEvent({ kind: 'trial_started', ...base }, tracked)?.valueToSum).toBe(0);
  });

  it('carries the price on the paid moment', () => {
    const event = toMetaEvent({ kind: 'trial_converted', ...base }, tracked)!;
    expect(event.valueToSum).toBe(59.99);
    expect(event.params).toEqual({
      fb_currency: 'USD',
      fb_content_id: 'cadence_pro_annual',
      fb_order_id: '2000000812345678',
    });
  });

  it('uses an id the server can reproduce', () => {
    const event = toMetaEvent({ kind: 'trial_started', ...base }, tracked)!;
    expect(event.eventId).toBe('StartTrial:2000000812345678');
    expect(event.eventId).toBe(eventIdFor('StartTrial', base.transactionId));
  });

  it('passes the consent flag through untouched', () => {
    expect(toMetaEvent({ kind: 'renewal', ...base }, untracked)?.advertiserTrackingEnabled).toBe(false);
  });
});

describe('SentEventLedger', () => {
  it('records an id once', () => {
    const ledger = new SentEventLedger();
    expect(ledger.record('a')).toBe(true);
    expect(ledger.record('a')).toBe(false);
    expect(ledger.has('a')).toBe(true);
  });

  it('forgets the oldest id past capacity', () => {
    const ledger = new SentEventLedger(2);
    ledger.record('a');
    ledger.record('b');
    ledger.record('c');
    expect(ledger.snapshot()).toEqual(['b', 'c']);
    expect(ledger.has('a')).toBe(false);
  });

  it('restores from a persisted snapshot', () => {
    const ledger = new SentEventLedger(3, ['w', 'x', 'y', 'z']);
    expect(ledger.snapshot()).toEqual(['x', 'y', 'z']);
  });
});
