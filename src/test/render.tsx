import { render } from '@testing-library/react-native';
import type { ReactElement } from 'react';

import { createDemoPurchasesService } from '@/services/purchases/demo';
import { createMemoryAdEvents } from '@/services/adEvents';
import { createDemoTrackingService } from '@/services/tracking';
import { createMemoryStore } from '@/lib/storage';
import { AppServicesProvider } from '@/state/AppServicesProvider';
import { createAppServices, type ServiceOverrides } from '@/state/services';
import { light, ThemeContext } from '@/ui/theme';
import type { AppConfig } from '@/config';

export const TEST_NOW = Date.UTC(2026, 11, 17, 15);

export const TEST_CONFIG: AppConfig = {
  revenueCatApiKey: null,
  entitlementId: 'pro',
  purchaseEventsChannel: 'server',
  metaEnabled: false,
  termsUrl: 'https://example.com/terms',
  privacyUrl: 'https://example.com/privacy',
};

/** Renders a screen against the demo store, with every side effect in memory. */
export async function renderWithServices(ui: ReactElement, overrides: ServiceOverrides = {}) {
  const purchases = createDemoPurchasesService({ latencyMs: 0, now: () => TEST_NOW });
  const tracking = createDemoTrackingService();
  const adEvents = createMemoryAdEvents();
  const store = createMemoryStore({ 'cadence.sessions': '3' });
  const services = createAppServices({
    config: TEST_CONFIG,
    purchases,
    tracking,
    adEvents,
    store,
    now: () => TEST_NOW,
    ...overrides,
  });
  const utils = await render(
    <ThemeContext.Provider value={{ scheme: 'light', colors: light }}>
      <AppServicesProvider services={services}>{ui}</AppServicesProvider>
    </ThemeContext.Provider>,
  );
  return { ...utils, services, purchases, tracking, adEvents };
}
