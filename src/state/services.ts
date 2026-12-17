import { Platform } from 'react-native';

import { type AppConfig, readConfig } from '@/config';
import type { AdEventsService } from '@/services/adEvents';
import { createDemoPurchasesService, type DemoPurchasesService, isDemoService } from '@/services/purchases/demo';
import type { PurchasesService } from '@/services/purchases/types';
import { createDemoTrackingService, type TrackingService } from '@/services/tracking';
import { createDeviceStore, type KeyValueStore } from '@/lib/storage';

import { AttributionController } from './attributionController';
import { createLiveServices } from './liveServices';
import { SubscriptionController } from './subscriptionController';

export interface AppServices {
  config: AppConfig;
  purchases: PurchasesService;
  /** Set only when the demo store is in use, so Settings can drive its scenarios. */
  demo: DemoPurchasesService | null;
  subscription: SubscriptionController;
  attribution: AttributionController;
}

export interface ServiceOverrides {
  config?: AppConfig;
  purchases?: PurchasesService;
  tracking?: TrackingService;
  adEvents?: AdEventsService | null;
  store?: KeyValueStore;
  now?: () => number;
}

/**
 * The composition root. Everything with a side effect is created here and
 * nowhere else, which is what lets tests and the web preview swap any piece.
 */
export function createAppServices(overrides: ServiceOverrides = {}): AppServices {
  const config = overrides.config ?? readConfig();
  const live = overrides.purchases ? null : createLiveServices(config);
  const demo = !overrides.purchases && !live ? createDemoPurchasesService() : null;
  const purchases = overrides.purchases ?? live?.purchases ?? demo!;
  const tracking =
    overrides.tracking ??
    live?.tracking ??
    createDemoTrackingService(Platform.OS === 'android' ? 'unavailable' : 'not-determined');
  const adEvents = overrides.adEvents !== undefined ? overrides.adEvents : (live?.adEvents ?? null);

  const attribution = new AttributionController({
    tracking,
    adEvents,
    purchases,
    store: overrides.store ?? createDeviceStore(),
    platform: Platform.OS === 'ios' || Platform.OS === 'android' ? Platform.OS : 'web',
    channel: config.purchaseEventsChannel,
    now: overrides.now,
  });

  const subscription = new SubscriptionController({
    purchases,
    onPurchase: (event) => attribution.onPurchase(event),
    now: overrides.now,
  });

  return {
    config,
    purchases,
    demo: isDemoService(purchases) ? purchases : null,
    subscription,
    attribution,
  };
}
