import { deepStrictEqual as assertEquals } from 'node:assert/strict';

import type { ApplyOutcome, RevenueCatEvent } from '../_shared/revenuecat.ts';
import { T0, trialStarted } from '../_shared/fixtures.ts';
import {
  handleWebhook,
  hmacHex,
  SIGNATURE_HEADER,
  timingSafeEqual,
  verifySignature,
  type WebhookDeps,
} from './handler.ts';

const AUTH = 'Bearer whsec-test-123';
const SECRET = 'signing-secret';

function deps(overrides: Partial<WebhookDeps> = {}) {
  const applied: RevenueCatEvent[] = [];
  const after: RevenueCatEvent[] = [];
  const d: WebhookDeps = {
    authorization: AUTH,
    applyEvent: (event) => {
      applied.push(event);
      return Promise.resolve<ApplyOutcome>('applied');
    },
    afterApply: (event) => {
      after.push(event);
      return Promise.resolve();
    },
    now: () => T0,
    ...overrides,
  };
  return { d, applied, after };
}

function request(body: unknown, headers: Record<string, string> = { authorization: AUTH }, method = 'POST') {
  return new Request('http://localhost/revenuecat-webhook', {
    method,
    headers,
    body: method === 'POST' ? (typeof body === 'string' ? body : JSON.stringify(body)) : undefined,
  });
}

const body = { api_version: '1.0', event: trialStarted() };

Deno.test('applies a valid event and answers with the outcome', async () => {
  const { d, applied, after } = deps();
  const res = await handleWebhook(request(body), d);
  assertEquals(res.status, 200);
  assertEquals(await res.json(), { outcome: 'applied' });
  assertEquals(
    applied.map((e) => e.id),
    [body.event.id],
  );
  assertEquals(after.length, 1);
});

Deno.test('rejects a wrong or missing Authorization header', async () => {
  const { d, applied } = deps();
  assertEquals((await handleWebhook(request(body, { authorization: 'Bearer nope' }), d)).status, 401);
  assertEquals((await handleWebhook(request(body, {}), d)).status, 401);
  assertEquals(applied.length, 0);
});

Deno.test('refuses everything when no Authorization value is configured', async () => {
  const { d } = deps({ authorization: '' });
  assertEquals((await handleWebhook(request(body, { authorization: '' }), d)).status, 401);
});

Deno.test('only accepts POST', async () => {
  const { d } = deps();
  assertEquals((await handleWebhook(request(null, { authorization: AUTH }, 'GET'), d)).status, 405);
});

Deno.test('rejects malformed JSON and incomplete events with 400', async () => {
  const { d, applied } = deps();
  assertEquals((await handleWebhook(request('{not json'), d)).status, 400);
  assertEquals((await handleWebhook(request({ api_version: '1.0', event: { id: 'x' } }), d)).status, 400);
  assertEquals(
    (await handleWebhook(request({ api_version: '1.0', event: { ...body.event, environment: 'STAGING' } }), d)).status,
    400,
  );
  assertEquals(applied.length, 0);
});

Deno.test('returns 500 when the database fails, so RevenueCat retries', async () => {
  const { d, after } = deps({ applyEvent: () => Promise.reject(new Error('connection reset')) });
  assertEquals((await handleWebhook(request(body), d)).status, 500);
  assertEquals(after.length, 0);
});

for (const outcome of ['duplicate', 'stale', 'ignored', 'unlinked'] as const) {
  Deno.test(`does not forward an event that ended ${outcome}`, async () => {
    const { d, after } = deps({ applyEvent: () => Promise.resolve(outcome) });
    const res = await handleWebhook(request(body), d);
    assertEquals(res.status, 200);
    assertEquals(after.length, 0);
  });
}

Deno.test('a failed forward never fails the webhook', async () => {
  const logs: string[] = [];
  const { d } = deps({
    afterApply: () => Promise.reject(new Error('meta 500')),
    log: (_level, message) => logs.push(message),
  });
  assertEquals((await handleWebhook(request(body), d)).status, 200);
  assertEquals(logs.includes('afterApply failed'), true);
});

Deno.test('hands background work to waitUntil instead of awaiting it', async () => {
  let pending: Promise<unknown> | null = null;
  let finished = false;
  const { d } = deps({
    afterApply: () => new Promise<void>((resolve) => setTimeout(() => ((finished = true), resolve()), 20)),
    waitUntil: (p) => (pending = p),
  });
  const res = await handleWebhook(request(body), d);
  assertEquals(res.status, 200);
  assertEquals(finished, false);
  await pending;
  assertEquals(finished, true);
});

Deno.test('signature: accepts a fresh valid signature over the raw body', async () => {
  const raw = JSON.stringify(body);
  const t = Math.floor(T0 / 1000);
  const header = `t=${t},v1=${await hmacHex(SECRET, `${t}.${raw}`)}`;
  const { d } = deps({ signingSecret: SECRET });
  const res = await handleWebhook(request(raw, { authorization: AUTH, [SIGNATURE_HEADER]: header }), d);
  assertEquals(res.status, 200);
});

Deno.test('signature: rejects missing, tampered and stale signatures', async () => {
  const raw = JSON.stringify(body);
  const t = Math.floor(T0 / 1000);
  const good = await hmacHex(SECRET, `${t}.${raw}`);
  const { d } = deps({ signingSecret: SECRET });

  assertEquals((await handleWebhook(request(raw), d)).status, 401);
  const tampered = raw.replace('cadence_pro_annual', 'cadence_pro_lifetime');
  assertEquals(
    (await handleWebhook(request(tampered, { authorization: AUTH, [SIGNATURE_HEADER]: `t=${t},v1=${good}` }), d))
      .status,
    401,
  );
  assertEquals(
    await verifySignature(`t=${t - 301},v1=${await hmacHex(SECRET, `${t - 301}.${raw}`)}`, raw, SECRET, T0),
    false,
  );
  assertEquals(
    await verifySignature(`t=${t - 299},v1=${await hmacHex(SECRET, `${t - 299}.${raw}`)}`, raw, SECRET, T0),
    true,
  );
  assertEquals(await verifySignature('v1=abc', raw, SECRET, T0), false);
});

Deno.test('timingSafeEqual compares whole values', () => {
  assertEquals(timingSafeEqual('abc', 'abc'), true);
  assertEquals(timingSafeEqual('abc', 'abd'), false);
  assertEquals(timingSafeEqual('abc', 'abcd'), false);
  assertEquals(timingSafeEqual('', ''), true);
});
