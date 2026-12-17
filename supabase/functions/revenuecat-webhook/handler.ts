import { type ApplyOutcome, parseWebhookBody, type RevenueCatEvent } from '../_shared/revenuecat.ts';

export interface WebhookDeps {
  /** Exact Authorization header value configured in RevenueCat. */
  authorization: string;
  /** RevenueCat's webhook signing secret. When set, unsigned requests are rejected. */
  signingSecret?: string | null;
  applyEvent(event: RevenueCatEvent): Promise<ApplyOutcome>;
  /** Runs after the response, only for events that changed state. */
  afterApply?(event: RevenueCatEvent): Promise<void>;
  /** Keeps background work alive after the response (EdgeRuntime.waitUntil on Supabase). */
  waitUntil?(promise: Promise<unknown>): void;
  now?(): number;
  log?(level: 'info' | 'warn' | 'error', message: string, data?: Record<string, unknown>): void;
}

export const SIGNATURE_HEADER = 'X-RevenueCat-Webhook-Signature';
export const SIGNATURE_TOLERANCE_S = 300;

const encoder = new TextEncoder();

/** Compares in time independent of where the inputs first differ. */
export function timingSafeEqual(a: string, b: string): boolean {
  const left = encoder.encode(a);
  const right = encoder.encode(b);
  let diff = left.length ^ right.length;
  const length = Math.max(left.length, right.length);
  for (let i = 0; i < length; i++) diff |= (left[i] ?? 0) ^ (right[i] ?? 0);
  return diff === 0;
}

export async function hmacHex(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, [
    'sign',
  ]);
  const mac = await crypto.subtle.sign('HMAC', key, encoder.encode(message));
  return [...new Uint8Array(mac)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Checks `t=<unix seconds>,v1=<hex>` against an HMAC-SHA256 of "<t>.<raw body>".
 * The raw body is used as received; re-serialising parsed JSON would change it.
 */
export async function verifySignature(
  header: string | null,
  rawBody: string,
  secret: string,
  nowMs: number,
): Promise<boolean> {
  if (!header) return false;
  const parts = Object.fromEntries(
    header.split(',').map((kv) => {
      const i = kv.indexOf('=');
      return [kv.slice(0, i).trim(), kv.slice(i + 1).trim()];
    }),
  );
  const t = Number(parts.t);
  const v1 = parts.v1;
  if (!Number.isInteger(t) || !v1) return false;
  if (Math.abs(nowMs / 1000 - t) > SIGNATURE_TOLERANCE_S) return false;
  return timingSafeEqual(await hmacHex(secret, `${t}.${rawBody}`), v1.toLowerCase());
}

function json(status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}

/**
 * RevenueCat expects a 2xx within 60 seconds and retries otherwise, reusing
 * the event id. So: authenticate, validate, write once, answer, and do any
 * slow work (forwarding to Meta) after the response.
 */
export async function handleWebhook(req: Request, deps: WebhookDeps): Promise<Response> {
  const now = deps.now ?? Date.now;
  const log = deps.log ?? (() => {});

  if (req.method !== 'POST') return json(405, { error: 'method_not_allowed' });

  if (!deps.authorization || !timingSafeEqual(req.headers.get('authorization') ?? '', deps.authorization)) {
    log('warn', 'webhook rejected: bad authorization');
    return json(401, { error: 'unauthorized' });
  }

  const raw = await req.text();

  if (
    deps.signingSecret &&
    !(await verifySignature(req.headers.get(SIGNATURE_HEADER), raw, deps.signingSecret, now()))
  ) {
    log('warn', 'webhook rejected: bad signature');
    return json(401, { error: 'bad_signature' });
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return json(400, { error: 'invalid_json' });
  }
  const body = parseWebhookBody(parsed);
  if (!body) return json(400, { error: 'invalid_event' });
  const { event } = body;

  let outcome: ApplyOutcome;
  try {
    outcome = await deps.applyEvent(event);
  } catch (error) {
    // A 5xx makes RevenueCat retry the same event id later, which is safe.
    log('error', 'apply_store_event failed', { id: event.id, type: event.type, error: String(error) });
    return json(500, { error: 'apply_failed' });
  }

  log('info', 'store event', { id: event.id, type: event.type, environment: event.environment, outcome });

  if (outcome === 'applied' && deps.afterApply) {
    const work = deps.afterApply(event).catch((error) => {
      log('error', 'afterApply failed', { id: event.id, error: String(error) });
    });
    if (deps.waitUntil) deps.waitUntil(work);
    else await work;
  }

  return json(200, { outcome });
}
