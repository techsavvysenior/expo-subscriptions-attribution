/**
 * The parts of a RevenueCat webhook event this backend reads.
 * Field names follow RevenueCat's "Event Types and Fields" reference.
 */
export interface SubscriberAttribute {
  value: string;
  updated_at_ms: number;
}

export interface RevenueCatEvent {
  id: string;
  type: string;
  app_id?: string;
  app_user_id: string;
  original_app_user_id?: string;
  aliases?: string[];
  event_timestamp_ms: number;
  environment: 'SANDBOX' | 'PRODUCTION';
  store?: string;
  product_id?: string;
  entitlement_ids?: string[] | null;
  period_type?: 'TRIAL' | 'INTRO' | 'NORMAL' | 'PROMOTIONAL' | 'PREPAID';
  purchased_at_ms?: number;
  expiration_at_ms?: number | null;
  transaction_id?: string;
  original_transaction_id?: string;
  is_trial_conversion?: boolean;
  cancel_reason?: string;
  price?: number | null;
  price_in_purchased_currency?: number | null;
  currency?: string | null;
  country_code?: string;
  subscriber_attributes?: Record<string, SubscriberAttribute>;
}

export interface RevenueCatWebhookBody {
  api_version: string;
  event: RevenueCatEvent;
}

/** Narrow runtime check, so a malformed body is a 400 and never reaches the database. */
export function parseWebhookBody(value: unknown): RevenueCatWebhookBody | null {
  if (typeof value !== 'object' || value === null) return null;
  const body = value as Partial<RevenueCatWebhookBody>;
  const event = body.event as Partial<RevenueCatEvent> | undefined;
  if (typeof body.api_version !== 'string' || typeof event !== 'object' || event === null) return null;
  if (typeof event.id !== 'string' || !event.id) return null;
  if (typeof event.type !== 'string' || !event.type) return null;
  if (typeof event.app_user_id !== 'string') return null;
  if (typeof event.event_timestamp_ms !== 'number' || !Number.isFinite(event.event_timestamp_ms)) return null;
  if (event.environment !== 'SANDBOX' && event.environment !== 'PRODUCTION') return null;
  return body as RevenueCatWebhookBody;
}

export function attribute(event: RevenueCatEvent, key: string): string | null {
  const value = event.subscriber_attributes?.[key]?.value;
  return typeof value === 'string' && value.trim() !== '' ? value : null;
}

export type ApplyOutcome = 'applied' | 'stale' | 'duplicate' | 'ignored' | 'unlinked';
