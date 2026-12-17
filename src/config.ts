import { Platform } from 'react-native';

export type PurchaseEventsChannel = 'server' | 'device';

export interface AppConfig {
  /** RevenueCat public SDK key for this platform. Without one the app runs on the demo store. */
  revenueCatApiKey: string | null;
  entitlementId: string;
  /**
   * Where Meta receives purchase events. `server` (default) means RevenueCat's
   * Meta integration or the bundled webhook sends them. `device` logs them
   * with the App Events SDK. Never both.
   */
  purchaseEventsChannel: PurchaseEventsChannel;
  metaEnabled: boolean;
  termsUrl: string;
  privacyUrl: string;
}

// Expo inlines EXPO_PUBLIC_* only when read with a literal property access.
const env = {
  rcIos: process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY,
  rcAndroid: process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY,
  entitlement: process.env.EXPO_PUBLIC_REVENUECAT_ENTITLEMENT,
  channel: process.env.EXPO_PUBLIC_PURCHASE_EVENTS_CHANNEL,
  meta: process.env.EXPO_PUBLIC_META_ENABLED,
  terms: process.env.EXPO_PUBLIC_TERMS_URL,
  privacy: process.env.EXPO_PUBLIC_PRIVACY_URL,
};

function nonEmpty(value: string | undefined): string | null {
  return value && value.trim() ? value.trim() : null;
}

export function readConfig(os: string = Platform.OS): AppConfig {
  const key = os === 'ios' ? env.rcIos : os === 'android' ? env.rcAndroid : undefined;
  return {
    revenueCatApiKey: nonEmpty(key),
    entitlementId: nonEmpty(env.entitlement) ?? 'pro',
    purchaseEventsChannel: env.channel === 'device' ? 'device' : 'server',
    metaEnabled: env.meta === 'true' && os !== 'web',
    // Apple's standard EULA applies when an app ships no terms of its own.
    termsUrl: nonEmpty(env.terms) ?? 'https://www.apple.com/legal/internet-services/itunes/dev/stdeula/',
    privacyUrl: nonEmpty(env.privacy) ?? 'https://example.com/privacy',
  };
}
