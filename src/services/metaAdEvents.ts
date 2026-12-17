import { Platform } from 'react-native';
import { AppEventsLogger, Settings } from 'react-native-fbsdk-next';

import type { AdEventsService } from './adEvents';

export function createMetaAdEvents(): AdEventsService {
  return {
    kind: 'meta',
    async start(advertiserTrackingEnabled) {
      if (Platform.OS === 'ios') await Settings.setAdvertiserTrackingEnabled(advertiserTrackingEnabled);
      Settings.setAdvertiserIDCollectionEnabled(advertiserTrackingEnabled);
      Settings.initializeSDK();
    },
    async setAdvertiserTracking(enabled) {
      if (Platform.OS === 'ios') await Settings.setAdvertiserTrackingEnabled(enabled);
      Settings.setAdvertiserIDCollectionEnabled(enabled);
    },
    async getAnonymousId() {
      try {
        return await AppEventsLogger.getAnonymousID();
      } catch {
        return null;
      }
    },
    async log(event) {
      if (event.name === 'fb_mobile_purchase') {
        AppEventsLogger.logPurchase(event.valueToSum, event.params.fb_currency, {
          ...event.params,
          event_id: event.eventId,
        });
        return;
      }
      AppEventsLogger.logEvent(event.name, event.valueToSum, { ...event.params, event_id: event.eventId });
    },
  };
}
