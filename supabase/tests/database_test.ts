/**
 * Database tests: the entitlement ledger, its ordering rules and Row Level Security.
 *
 * Runs the real migration against PGlite (Postgres compiled to WebAssembly)
 * with a small Supabase stub, then acts as different roles.
 */
import { PGlite } from 'npm:@electric-sql/pglite@0.6';
import { deepStrictEqual as assertEquals, rejects as assertRejects } from 'node:assert/strict';

import type { RevenueCatEvent } from '../functions/_shared/revenuecat.ts';
import { T0, trialConverted, trialStarted, USER_ID } from '../functions/_shared/fixtures.ts';

const BOB = '22222222-2222-4222-8222-222222222222';
const DAY = 86_400_000;

const here = new URL('.', import.meta.url);
const read = (path: string) => Deno.readTextFileSync(new URL(path, here));

async function setup() {
  const db = new PGlite();
  await db.exec(read('./supabase_stub.sql'));
  for (const file of [...Deno.readDirSync(new URL('../migrations/', here))].map((f) => f.name).sort()) {
    await db.exec(read(`../migrations/${file}`));
  }
  await db.exec(
    `insert into auth.users (id, email) values ('${USER_ID}', 'alice@test.dev'), ('${BOB}', 'bob@test.dev');`,
  );
  return db;
}

async function as<T>(db: PGlite, role: 'service_role' | 'authenticated', userId: string | null, fn: () => Promise<T>) {
  await db.exec(`set role ${role}; select set_config('request.jwt.claim.sub', '${userId ?? ''}', false);`);
  try {
    return await fn();
  } finally {
    await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false);`);
  }
}

async function apply(db: PGlite, event: RevenueCatEvent): Promise<string> {
  return await as(db, 'service_role', null, async () => {
    const { rows } = await db.query<{ outcome: string }>('select public.apply_store_event($1::jsonb) as outcome', [
      JSON.stringify(event),
    ]);
    return rows[0]!.outcome;
  });
}

async function entitlement(db: PGlite, userId = USER_ID) {
  const { rows } = await db.query<{ status: string; will_renew: boolean; product_id: string; last_event_id: string }>(
    'select status, will_renew, product_id, last_event_id from public.entitlements where user_id = $1',
    [userId],
  );
  return rows[0] ?? null;
}

Deno.test('a trial start creates a trial entitlement', async () => {
  const db = await setup();
  assertEquals(await apply(db, trialStarted()), 'applied');
  assertEquals(await entitlement(db), {
    status: 'trial',
    will_renew: true,
    product_id: 'cadence_pro_annual',
    last_event_id: trialStarted().id,
  });
});

Deno.test('a retried delivery is recorded once', async () => {
  const db = await setup();
  assertEquals(await apply(db, trialStarted()), 'applied');
  assertEquals(await apply(db, trialStarted()), 'duplicate');
  const { rows } = await db.query<{ n: number }>('select count(*)::int as n from public.store_events');
  assertEquals(rows[0]!.n, 1);
});

Deno.test('an older event arriving late never overwrites a newer state', async () => {
  const db = await setup();
  assertEquals(await apply(db, trialConverted()), 'applied');
  assertEquals(await apply(db, trialStarted()), 'stale');
  assertEquals((await entitlement(db))?.status, 'active');
});

Deno.test('walks the full lifecycle', async () => {
  const db = await setup();
  const step = (type: string, ms: number, extra: Partial<RevenueCatEvent> = {}) =>
    apply(db, trialConverted({ id: `evt-${type}-${ms}`, type, event_timestamp_ms: ms, ...extra }));

  await apply(db, trialStarted());
  await apply(db, trialConverted());
  assertEquals((await entitlement(db))?.status, 'active');

  await step('CANCELLATION', T0 + 20 * DAY, { cancel_reason: 'UNSUBSCRIBE' });
  assertEquals(await entitlement(db).then((e) => [e?.status, e?.will_renew]), ['cancelled', false]);

  await step('UNCANCELLATION', T0 + 21 * DAY);
  assertEquals(await entitlement(db).then((e) => [e?.status, e?.will_renew]), ['active', true]);

  await step('BILLING_ISSUE', T0 + 372 * DAY, { expiration_at_ms: T0 + 388 * DAY });
  assertEquals((await entitlement(db))?.status, 'grace');

  await step('EXPIRATION', T0 + 388 * DAY);
  assertEquals((await entitlement(db))?.status, 'expired');
});

Deno.test('a refund is a cancellation by customer support', async () => {
  const db = await setup();
  await apply(db, trialConverted());
  await apply(
    db,
    trialConverted({
      id: 'refund-1',
      type: 'CANCELLATION',
      cancel_reason: 'CUSTOMER_SUPPORT',
      event_timestamp_ms: T0 + 9 * DAY,
      price: -59.99,
    }),
  );
  assertEquals((await entitlement(db))?.status, 'refunded');
});

Deno.test('events that do not change access are kept but ignored', async () => {
  const db = await setup();
  assertEquals(await apply(db, trialStarted({ id: 'test-1', type: 'TEST' })), 'ignored');
  assertEquals(await apply(db, trialStarted({ id: 'pc-1', type: 'PRODUCT_CHANGE' })), 'ignored');
  assertEquals(await entitlement(db), null);
});

Deno.test('anonymous purchases are kept as unlinked until the user is known', async () => {
  const db = await setup();
  const anon = '$RCAnonymousID:8f2b0c1d4e5f4a6b9c7d8e9f0a1b2c3d';
  assertEquals(await apply(db, trialStarted({ app_user_id: anon, aliases: [anon] })), 'unlinked');
  // After the app logs in, RevenueCat lists the real id among the aliases.
  assertEquals(await apply(db, trialConverted({ app_user_id: anon, aliases: [anon, USER_ID] })), 'applied');
  assertEquals((await entitlement(db))?.status, 'active');
});

Deno.test('users read only their own entitlement', async () => {
  const db = await setup();
  await apply(db, trialStarted());
  const mine = await as(db, 'authenticated', USER_ID, () => db.query('select status from public.entitlements'));
  const bobs = await as(db, 'authenticated', BOB, () => db.query('select status from public.entitlements'));
  assertEquals(mine.rows, [{ status: 'trial' }]);
  assertEquals(bobs.rows, []);
});

Deno.test('has_entitlement answers for the signed-in user', async () => {
  const db = await setup();
  await apply(db, trialStarted({ expiration_at_ms: Date.now() + 7 * DAY }));
  const check = (userId: string) =>
    as(db, 'authenticated', userId, async () => {
      const { rows } = await db.query<{ ok: boolean }>("select public.has_entitlement('pro') as ok");
      return rows[0]!.ok;
    });
  assertEquals(await check(USER_ID), true);
  assertEquals(await check(BOB), false);
});

Deno.test('clients cannot write entitlements, read raw events or call the writer', async () => {
  const db = await setup();
  await as(db, 'authenticated', USER_ID, async () => {
    await assertRejects(() =>
      db.query(
        `insert into public.entitlements (user_id, entitlement_id, status, product_id, period_type, environment, will_renew, last_event_id, last_event_ms)
         values ('${USER_ID}', 'pro', 'active', 'x', 'NORMAL', 'PRODUCTION', true, 'x', 1)`,
      ),
    );
    await assertRejects(() => db.query('select * from public.store_events'));
    await assertRejects(() => db.query(`select public.apply_store_event('{}'::jsonb)`));
  });
});

Deno.test('rejects an event without the fields it needs', async () => {
  const db = await setup();
  await as(db, 'service_role', null, async () => {
    await assertRejects(() => db.query(`select public.apply_store_event('{"type":"RENEWAL"}'::jsonb)`));
  });
});
