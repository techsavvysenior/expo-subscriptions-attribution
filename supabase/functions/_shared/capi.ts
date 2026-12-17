/**
 * Meta Conversions API, app events.
 *
 * Optional. Use it when purchases should reach Meta from this backend instead
 * of RevenueCat's built-in Meta integration. Run one or the other: Meta only
 * removes duplicates that share an event name and event_id, and the two
 * senders do not share ids.
 */
import { attribute, type RevenueCatEvent } from './revenuecat.ts';

export type CapiEventName = 'StartTrial' | 'Subscribe' | 'Purchase';

/** Positions follow Meta's extinfo table. Index 4 (OS version) is required. */
export type ExtInfo = [
  string,
  string,
  string,
  string,
  string,
  string,
  string,
  string,
  string,
  number,
  number,
  string,
  number,
  number,
  number,
  string,
];

export interface CapiServerEvent {
  event_name: CapiEventName;
  event_time: number;
  event_id: string;
  action_source: 'app';
  user_data: {
    anon_id?: string;
    madid?: string;
    client_ip_address?: string;
    external_id?: string;
  };
  custom_data: { currency: string; value: number; order_id?: string };
  app_data: {
    advertiser_tracking_enabled: 0 | 1;
    application_tracking_enabled: 0 | 1;
    extinfo: ExtInfo;
  };
}

const ZERO_ID = /^0{8}-0{4}-0{4}-0{4}-0{12}$/;

export function capiEventName(event: RevenueCatEvent): CapiEventName | null {
  switch (event.type) {
    case 'INITIAL_PURCHASE':
      return event.period_type === 'TRIAL' ? 'StartTrial' : 'Subscribe';
    case 'RENEWAL':
      // Includes the trial conversion (is_trial_conversion), the moment that matters most.
      return 'Subscribe';
    case 'NON_RENEWING_PURCHASE':
      return 'Purchase';
    default:
      return null;
  }
}

async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export interface CapiContext {
  bundleId: string;
}

/**
 * Builds the server event, or null when Meta could not attribute it anyway
 * (no install id and no advertising id) or the event is not a revenue moment.
 */
export async function buildCapiEvent(event: RevenueCatEvent, ctx: CapiContext): Promise<CapiServerEvent | null> {
  const name = capiEventName(event);
  if (!name || !event.transaction_id) return null;

  const isAndroid = event.store === 'PLAY_STORE';
  const anonId = attribute(event, '$fbAnonId');
  const rawAdId = attribute(event, isAndroid ? '$gpsAdId' : '$idfa');
  // An all-zero IDFA means the user did not allow tracking.
  const madid = rawAdId && !ZERO_ID.test(rawAdId) ? rawAdId : null;
  if (!anonId && !madid) return null;

  const osVersion = attribute(event, 'os_version');
  if (!osVersion) return null;

  const ip = attribute(event, '$ip');
  const appVersion = attribute(event, 'app_version') ?? '';
  const locale = attribute(event, 'locale') ?? '';
  const value = name === 'StartTrial' ? 0 : Math.round((event.price_in_purchased_currency ?? 0) * 100) / 100;

  return {
    event_name: name,
    event_time: Math.floor((event.purchased_at_ms ?? event.event_timestamp_ms) / 1000),
    event_id: `${name}:${event.transaction_id}`,
    action_source: 'app',
    user_data: {
      ...(anonId ? { anon_id: anonId } : {}),
      ...(madid ? { madid } : {}),
      ...(ip ? { client_ip_address: ip } : {}),
      external_id: await sha256Hex(event.original_app_user_id ?? event.app_user_id),
    },
    custom_data: {
      currency: (event.currency ?? 'USD').toUpperCase(),
      value,
      order_id: event.transaction_id,
    },
    app_data: {
      // On iOS this mirrors ATT. Google Play has no equivalent prompt.
      advertiser_tracking_enabled: isAndroid || madid ? 1 : 0,
      application_tracking_enabled: 1,
      extinfo: [
        isAndroid ? 'a2' : 'i2',
        ctx.bundleId,
        '',
        appVersion,
        osVersion,
        '',
        locale,
        '',
        '',
        0,
        0,
        '',
        0,
        0,
        0,
        '',
      ],
    },
  };
}

export interface CapiSendOptions {
  datasetId: string;
  accessToken: string;
  graphVersion: string;
  testEventCode?: string | null;
  fetch?: typeof fetch;
}

export class CapiError extends Error {
  constructor(
    readonly status: number,
    readonly body: string,
  ) {
    super(`Conversions API responded ${status}`);
  }
}

export async function sendCapiEvents(
  events: CapiServerEvent[],
  options: CapiSendOptions,
): Promise<{ events_received: number }> {
  const doFetch = options.fetch ?? fetch;
  const url = `https://graph.facebook.com/${options.graphVersion}/${encodeURIComponent(options.datasetId)}/events`;
  const res = await doFetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      data: events,
      access_token: options.accessToken,
      ...(options.testEventCode ? { test_event_code: options.testEventCode } : {}),
    }),
  });
  const text = await res.text();
  if (!res.ok) throw new CapiError(res.status, text);
  return JSON.parse(text) as { events_received: number };
}
