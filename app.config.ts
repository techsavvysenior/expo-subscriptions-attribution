import type { ConfigContext, ExpoConfig } from 'expo/config';

/**
 * Meta's App ID and client token come from the environment, so the same
 * project builds with or without the Meta SDK. Without them the native module
 * is still linked, but the app never initialises it (see src/config.ts).
 */
const metaAppId = process.env.META_APP_ID;
const metaClientToken = process.env.META_CLIENT_TOKEN;
const withMeta = Boolean(metaAppId && metaClientToken);

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'Cadence',
  slug: 'expo-subscriptions-attribution',
  version: '1.0.0',
  orientation: 'portrait',
  icon: './assets/icon.png',
  scheme: 'cadence',
  userInterfaceStyle: 'automatic',
  ios: {
    supportsTablet: true,
    bundleIdentifier: 'com.example.cadence',
    config: { usesNonExemptEncryption: false },
  },
  android: {
    package: 'com.example.cadence',
    adaptiveIcon: {
      backgroundColor: '#0E6E5A',
      foregroundImage: './assets/android-icon-foreground.png',
      backgroundImage: './assets/android-icon-background.png',
      monochromeImage: './assets/android-icon-monochrome.png',
    },
  },
  web: { favicon: './assets/favicon.png', output: 'single' },
  plugins: [
    'expo-router',
    'expo-secure-store',
    'expo-web-browser',
    [
      'expo-tracking-transparency',
      {
        userTrackingPermission:
          'Allowing tracking lets Cadence measure which of its ads brought you here. It does not change how the app works.',
      },
    ],
    ...(withMeta
      ? [
          [
            'react-native-fbsdk-next',
            {
              appID: metaAppId,
              clientToken: metaClientToken,
              displayName: 'Cadence',
              scheme: `fb${metaAppId}`,
              // The app calls initializeSDK() itself, after reading the ATT status.
              isAutoInitEnabled: false,
              autoLogAppEventsEnabled: true,
              // Off until the user allows tracking. Turned on at runtime.
              advertiserIDCollectionEnabled: false,
              // expo-tracking-transparency owns the ATT purpose string.
              iosUserTrackingPermission: false,
            },
          ] as [string, Record<string, unknown>],
        ]
      : []),
  ],
  experiments: { typedRoutes: true },
});
