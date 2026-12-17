import type { RevenueCatEvent } from './revenuecat.ts';

export const USER_ID = '11111111-1111-4111-8111-111111111111';
export const T0 = Date.UTC(2026, 11, 17, 15, 0, 0);
const DAY = 86_400_000;

/** A trial start on iOS, shaped like RevenueCat's INITIAL_PURCHASE payload. */
export function trialStarted(overrides: Partial<RevenueCatEvent> = {}): RevenueCatEvent {
  return {
    id: 'CDD8D1E4-3E4B-4C1A-9E58-2B7C2D3E4F01',
    type: 'INITIAL_PURCHASE',
    app_id: 'app1a2b3c4',
    app_user_id: USER_ID,
    original_app_user_id: USER_ID,
    aliases: [USER_ID],
    event_timestamp_ms: T0,
    environment: 'PRODUCTION',
    store: 'APP_STORE',
    product_id: 'cadence_pro_annual',
    entitlement_ids: ['pro'],
    period_type: 'TRIAL',
    purchased_at_ms: T0,
    expiration_at_ms: T0 + 7 * DAY,
    transaction_id: '2000000812345678',
    original_transaction_id: '2000000812345678',
    price: 0,
    price_in_purchased_currency: 0,
    currency: 'USD',
    subscriber_attributes: {
      $fbAnonId: { value: 'XZ1A2B3C4D-5E6F-4A7B-8C9D-0E1F2A3B4C5D', updated_at_ms: T0 },
      $idfa: { value: '6D92078A-8246-4BA4-AE5B-76104861E7DC', updated_at_ms: T0 },
      $ip: { value: '203.0.113.7', updated_at_ms: T0 },
      os_version: { value: '26.1', updated_at_ms: T0 },
      app_version: { value: '1.0.0', updated_at_ms: T0 },
      locale: { value: 'en-US', updated_at_ms: T0 },
    },
    ...overrides,
  };
}

/** The trial converting to paid seven days later. */
export function trialConverted(overrides: Partial<RevenueCatEvent> = {}): RevenueCatEvent {
  return trialStarted({
    id: 'CDD8D1E4-3E4B-4C1A-9E58-2B7C2D3E4F02',
    type: 'RENEWAL',
    period_type: 'NORMAL',
    is_trial_conversion: true,
    event_timestamp_ms: T0 + 7 * DAY,
    purchased_at_ms: T0 + 7 * DAY,
    expiration_at_ms: T0 + 372 * DAY,
    transaction_id: '2000000812399999',
    price: 59.99,
    price_in_purchased_currency: 59.99,
    ...overrides,
  });
}
