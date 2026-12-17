import { deepStrictEqual as assertEquals } from 'node:assert/strict';

import { buildCapiEvent, CapiError, capiEventName, sendCapiEvents } from './capi.ts';
import { T0, trialConverted, trialStarted, USER_ID } from './fixtures.ts';

const ctx = { bundleId: 'com.example.cadence' };

Deno.test('maps the subscription lifecycle to Meta standard events', () => {
  assertEquals(capiEventName(trialStarted()), 'StartTrial');
  assertEquals(capiEventName(trialStarted({ period_type: 'NORMAL' })), 'Subscribe');
  assertEquals(capiEventName(trialConverted()), 'Subscribe');
  assertEquals(capiEventName(trialStarted({ type: 'NON_RENEWING_PURCHASE' })), 'Purchase');
  for (const type of ['CANCELLATION', 'EXPIRATION', 'BILLING_ISSUE', 'TEST', 'TRANSFER']) {
    assertEquals(capiEventName(trialStarted({ type })), null);
  }
});

Deno.test('builds a StartTrial worth zero with a stable event id', async () => {
  const event = await buildCapiEvent(trialStarted(), ctx);
  assertEquals(event?.event_name, 'StartTrial');
  assertEquals(event?.event_id, 'StartTrial:2000000812345678');
  assertEquals(event?.event_time, Math.floor(T0 / 1000));
  assertEquals(event?.action_source, 'app');
  assertEquals(event?.custom_data, { currency: 'USD', value: 0, order_id: '2000000812345678' });
});

Deno.test('carries the price on the trial conversion', async () => {
  const event = await buildCapiEvent(trialConverted(), ctx);
  assertEquals(event?.event_name, 'Subscribe');
  assertEquals(event?.custom_data.value, 59.99);
  assertEquals(event?.event_id, 'Subscribe:2000000812399999');
});

Deno.test('fills user_data with the install id, advertising id, IP and a hashed user id', async () => {
  const event = await buildCapiEvent(trialStarted(), ctx);
  assertEquals(event?.user_data.anon_id, 'XZ1A2B3C4D-5E6F-4A7B-8C9D-0E1F2A3B4C5D');
  assertEquals(event?.user_data.madid, '6D92078A-8246-4BA4-AE5B-76104861E7DC');
  assertEquals(event?.user_data.client_ip_address, '203.0.113.7');
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(USER_ID));
  const hex = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
  assertEquals(event?.user_data.external_id, hex);
});

Deno.test('builds a 16 item extinfo with the required OS version', async () => {
  const ios = await buildCapiEvent(trialStarted(), ctx);
  assertEquals(ios?.app_data.extinfo.length, 16);
  assertEquals(ios?.app_data.extinfo[0], 'i2');
  assertEquals(ios?.app_data.extinfo[1], 'com.example.cadence');
  assertEquals(ios?.app_data.extinfo[3], '1.0.0');
  assertEquals(ios?.app_data.extinfo[4], '26.1');
  assertEquals(ios?.app_data.extinfo[6], 'en-US');

  const android = await buildCapiEvent(
    trialStarted({
      store: 'PLAY_STORE',
      subscriber_attributes: {
        ...trialStarted().subscriber_attributes,
        $gpsAdId: { value: '38400000-8cf0-11bd-b23e-10b96e40000d', updated_at_ms: T0 },
      },
    }),
    ctx,
  );
  assertEquals(android?.app_data.extinfo[0], 'a2');
  assertEquals(android?.user_data.madid, '38400000-8cf0-11bd-b23e-10b96e40000d');
});

Deno.test('marks iOS events as untracked when the IDFA is zeroed', async () => {
  const attrs = { ...trialStarted().subscriber_attributes };
  attrs.$idfa = { value: '00000000-0000-0000-0000-000000000000', updated_at_ms: T0 };
  const event = await buildCapiEvent(trialStarted({ subscriber_attributes: attrs }), ctx);
  assertEquals(event?.app_data.advertiser_tracking_enabled, 0);
  assertEquals(event?.user_data.madid, undefined);
  assertEquals(event?.user_data.anon_id !== undefined, true);
});

Deno.test('skips events Meta could not attribute', async () => {
  assertEquals(await buildCapiEvent(trialStarted({ subscriber_attributes: {} }), ctx), null);
  const noOs = { ...trialStarted().subscriber_attributes };
  delete noOs.os_version;
  assertEquals(await buildCapiEvent(trialStarted({ subscriber_attributes: noOs }), ctx), null);
  assertEquals(await buildCapiEvent(trialStarted({ transaction_id: undefined }), ctx), null);
});

Deno.test('posts to the dataset endpoint with an optional test code', async () => {
  const calls: { url: string; body: Record<string, unknown> }[] = [];
  const fakeFetch = ((url: string, init: RequestInit) => {
    calls.push({ url, body: JSON.parse(String(init.body)) });
    return Promise.resolve(new Response(JSON.stringify({ events_received: 1 }), { status: 200 }));
  }) as typeof fetch;
  const event = (await buildCapiEvent(trialStarted(), ctx))!;
  const res = await sendCapiEvents([event], {
    datasetId: '123456789',
    accessToken: 'token',
    graphVersion: 'v25.0',
    testEventCode: 'TEST123',
    fetch: fakeFetch,
  });
  assertEquals(res.events_received, 1);
  assertEquals(calls[0]?.url, 'https://graph.facebook.com/v25.0/123456789/events');
  assertEquals(calls[0]?.body.test_event_code, 'TEST123');
  assertEquals((calls[0]?.body.data as unknown[]).length, 1);
});

Deno.test('surfaces Meta errors with the response body', async () => {
  const fakeFetch = (() =>
    Promise.resolve(new Response('{"error":{"message":"Invalid parameter"}}', { status: 400 }))) as typeof fetch;
  const event = (await buildCapiEvent(trialStarted(), ctx))!;
  let caught: unknown;
  try {
    await sendCapiEvents([event], { datasetId: '1', accessToken: 't', graphVersion: 'v25.0', fetch: fakeFetch });
  } catch (error) {
    caught = error;
  }
  assertEquals(caught instanceof CapiError && caught.status === 400 && caught.body.includes('Invalid parameter'), true);
});
