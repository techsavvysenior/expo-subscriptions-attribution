/**
 * Maps subscription lifecycle moments to Meta standard events.
 *
 * Each purchase is reported by exactly one sender (see PurchaseEventsChannel).
 * The event id is still derived from the store transaction, never from a
 * random value or a clock, for two reasons: a listener firing twice on the
 * device must not double count, and the id shown in Settings is the one to
 * search for in Events Manager. The webhook builds ids the same way.
 */

import type { TrackingPermissions } from './consent';

export type LifecycleEvent =
  | { kind: 'trial_started'; transactionId: string; productId: string; currency: string; price: number }
  | { kind: 'trial_converted'; transactionId: string; productId: string; currency: string; price: number }
  | { kind: 'subscription_started'; transactionId: string; productId: string; currency: string; price: number }
  | { kind: 'renewal'; transactionId: string; productId: string; currency: string; price: number }
  | { kind: 'one_time_purchase'; transactionId: string; productId: string; currency: string; price: number }
  | { kind: 'refund'; transactionId: string; productId: string; currency: string; price: number };

/** Names as Meta's App Events SDK and Conversions API spell them. */
export type MetaEventName = 'StartTrial' | 'Subscribe' | 'fb_mobile_purchase';

export interface MetaEvent {
  name: MetaEventName;
  eventId: string;
  valueToSum: number;
  params: {
    fb_currency: string;
    fb_content_id: string;
    fb_order_id: string;
  };
  advertiserTrackingEnabled: boolean;
}

/**
 * Trial starts are worth zero at the moment they happen. Reporting the full
 * price would tell Meta's optimiser every trial is a paying customer, so the
 * value is left at 0 and the paid moment carries the revenue.
 */
export function toMetaEvent(event: LifecycleEvent, permissions: TrackingPermissions): MetaEvent | null {
  const name = metaName(event.kind);
  if (!name) return null;
  const value = event.kind === 'trial_started' ? 0 : round2(event.price);
  return {
    name,
    eventId: eventIdFor(name, event.transactionId),
    valueToSum: value,
    params: {
      fb_currency: event.currency.toUpperCase(),
      fb_content_id: event.productId,
      fb_order_id: event.transactionId,
    },
    advertiserTrackingEnabled: permissions.advertiserTrackingEnabled,
  };
}

function metaName(kind: LifecycleEvent['kind']): MetaEventName | null {
  switch (kind) {
    case 'trial_started':
      return 'StartTrial';
    case 'trial_converted':
    case 'subscription_started':
    case 'renewal':
      return 'Subscribe';
    case 'one_time_purchase':
      return 'fb_mobile_purchase';
    case 'refund':
      // Meta has no standard refund event. Refunds are reconciled server side.
      return null;
  }
}

/** "<event name>:<store transaction id>", the same format the webhook uses. */
export function eventIdFor(name: MetaEventName, transactionId: string): string {
  return `${name}:${transactionId}`;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Keeps a small window of ids already sent from this device, so a retried
 * purchase callback or a listener firing twice never doubles an event.
 */
export class SentEventLedger {
  private readonly ids: string[] = [];

  constructor(
    private readonly capacity = 200,
    seed: readonly string[] = [],
  ) {
    for (const id of seed.slice(-capacity)) this.ids.push(id);
  }

  has(id: string): boolean {
    return this.ids.includes(id);
  }

  /** Returns false when the id was already recorded. */
  record(id: string): boolean {
    if (this.has(id)) return false;
    this.ids.push(id);
    if (this.ids.length > this.capacity) this.ids.shift();
    return true;
  }

  snapshot(): string[] {
    return [...this.ids];
  }
}
