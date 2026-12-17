import type { AppConfig } from '@/config';
import type { AdEventsService } from '@/services/adEvents';
import type { PurchasesService } from '@/services/purchases/types';
import type { TrackingService } from '@/services/tracking';

export interface LiveServices {
  purchases: PurchasesService;
  tracking: TrackingService;
  adEvents: AdEventsService | null;
}

/**
 * Web build. Store purchases do not exist in a browser, so the app runs on
 * the demo store and no native SDK is bundled. See liveServices.native.ts.
 */
export function createLiveServices(_config: AppConfig): LiveServices | null {
  return null;
}
