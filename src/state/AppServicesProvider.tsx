import { createContext, type ReactNode, useContext, useEffect, useMemo, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { hasAccess } from '@/domain/entitlement';

import type { AttributionState } from './attributionController';
import { type AppServices, createAppServices } from './services';
import type { SubscriptionState } from './subscriptionController';

const ServicesContext = createContext<AppServices | null>(null);

export function AppServicesProvider({ children, services }: { children: ReactNode; services?: AppServices }) {
  const value = useMemo(() => services ?? createAppServices(), [services]);

  useEffect(() => {
    void value.attribution.start();
    void value.subscription.load();
    // The user may change tracking in Settings while the app is in the background.
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void value.attribution.refreshTracking();
    });
    return () => {
      sub.remove();
      value.subscription.dispose();
    };
  }, [value]);

  return <ServicesContext.Provider value={value}>{children}</ServicesContext.Provider>;
}

export function useServices(): AppServices {
  const services = useContext(ServicesContext);
  if (!services) throw new Error('useServices must be used inside AppServicesProvider');
  return services;
}

export function useSubscription(): SubscriptionState & { isPro: boolean } {
  const { subscription } = useServices();
  const state = useSyncExternalStore(subscription.subscribe, subscription.getState, subscription.getState);
  return { ...state, isPro: hasAccess(state.entitlement) };
}

export function useAttribution(): AttributionState {
  const { attribution } = useServices();
  return useSyncExternalStore(attribution.subscribe, attribution.getState, attribution.getState);
}
