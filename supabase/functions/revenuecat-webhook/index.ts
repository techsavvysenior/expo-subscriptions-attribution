import { createClient } from 'npm:@supabase/supabase-js@2';

import { buildCapiEvent, sendCapiEvents } from '../_shared/capi.ts';
import type { ApplyOutcome, RevenueCatEvent } from '../_shared/revenuecat.ts';
import { handleWebhook } from './handler.ts';

const env = (key: string) => Deno.env.get(key)?.trim() || null;

const supabase = createClient(env('SUPABASE_URL')!, env('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const meta = {
  datasetId: env('META_DATASET_ID'),
  accessToken: env('META_CAPI_TOKEN'),
  graphVersion: env('META_GRAPH_VERSION') ?? 'v25.0',
  testEventCode: env('META_TEST_EVENT_CODE'),
  bundleId: env('APP_BUNDLE_ID') ?? '',
};

async function forwardToMeta(event: RevenueCatEvent): Promise<void> {
  if (!meta.datasetId || !meta.accessToken) return;
  // Sandbox purchases only go to Test Events, never into production reporting.
  if (event.environment === 'SANDBOX' && !meta.testEventCode) return;
  const capi = await buildCapiEvent(event, { bundleId: meta.bundleId });
  if (!capi) return;
  await sendCapiEvents([capi], {
    datasetId: meta.datasetId,
    accessToken: meta.accessToken,
    graphVersion: meta.graphVersion,
    testEventCode: event.environment === 'SANDBOX' ? meta.testEventCode : null,
  });
}

declare const EdgeRuntime: { waitUntil(promise: Promise<unknown>): void } | undefined;

Deno.serve((req) =>
  handleWebhook(req, {
    authorization: env('REVENUECAT_WEBHOOK_AUTH') ?? '',
    signingSecret: env('REVENUECAT_WEBHOOK_SIGNING_SECRET'),
    async applyEvent(event) {
      const { data, error } = await supabase.rpc('apply_store_event', { p_event: event });
      if (error) throw error;
      return data as ApplyOutcome;
    },
    afterApply: forwardToMeta,
    waitUntil: typeof EdgeRuntime === 'undefined' ? undefined : (p) => EdgeRuntime!.waitUntil(p),
    log: (level, message, data) => console[level](JSON.stringify({ message, ...data })),
  }),
);
