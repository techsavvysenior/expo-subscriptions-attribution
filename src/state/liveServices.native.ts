import type { AppConfig } from '@/config';
import { createMetaAdEvents } from '@/services/metaAdEvents';
import { createRevenueCatService } from '@/services/purchases/revenuecat';
import { createTrackingService } from '@/services/tracking';

import type { LiveServices } from './liveServices';

/** iOS and Android: real store, real ATT, real Meta SDK, when keys are present. */
export function createLiveServices(config: AppConfig): LiveServices | null {
  if (!config.revenueCatApiKey) return null;
  return {
    purchases: createRevenueCatService({
      apiKey: config.revenueCatApiKey,
      entitlementId: config.entitlementId,
      debugLogs: __DEV__,
    }),
    tracking: createTrackingService(),
    adEvents: config.metaEnabled ? createMetaAdEvents() : null,
  };
}
