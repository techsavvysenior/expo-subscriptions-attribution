/* Native SDKs have no JavaScript implementation under Jest. */

jest.mock('react-native-fbsdk-next', () => ({
  Settings: {
    initializeSDK: jest.fn(),
    setAdvertiserTrackingEnabled: jest.fn().mockResolvedValue(true),
    setAdvertiserIDCollectionEnabled: jest.fn(),
  },
  AppEventsLogger: {
    logEvent: jest.fn(),
    logPurchase: jest.fn(),
    getAnonymousID: jest.fn().mockResolvedValue('XZ0000TEST-ANON-ID'),
  },
}));

jest.mock('react-native-purchases', () => ({
  __esModule: true,
  default: {},
  INTRO_ELIGIBILITY_STATUS: {},
  LOG_LEVEL: {},
  DEVICE_IDENTIFIER_COLLECTION_MODE: {},
}));

jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);

jest.mock('expo-web-browser', () => ({ openBrowserAsync: jest.fn().mockResolvedValue({ type: 'opened' }) }));
