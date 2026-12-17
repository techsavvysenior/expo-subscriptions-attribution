import Constants from 'expo-constants';
import { Platform } from 'react-native';
import Purchases, {
  type CustomerInfo,
  DEVICE_IDENTIFIER_COLLECTION_MODE,
  INTRO_ELIGIBILITY_STATUS,
  LOG_LEVEL,
  type PurchasesPackage,
} from 'react-native-purchases';

import type { EntitlementSnapshot } from '@/domain/entitlement';
import { type Plan, toPlan } from '@/domain/plans';

import {
  customerInfoToSnapshot,
  failureKind,
  isPurchasesError,
  lifecycleForPurchase,
  packageToPlanInput,
  RC_ERROR,
} from './revenuecatMapping';
import type { AttributionIdentifiers, PurchaseOutcome, PurchasesService, RestoreOutcome } from './types';

export interface RevenueCatConfig {
  apiKey: string;
  entitlementId: string;
  /** Your own user id. Leave undefined to let RevenueCat create an anonymous one. */
  appUserId?: string;
  debugLogs?: boolean;
}

export function createRevenueCatService(config: RevenueCatConfig): PurchasesService {
  Purchases.configure({
    apiKey: config.apiKey,
    appUserID: config.appUserId ?? null,
    // Nothing that identifies the device leaves it until the user allows tracking.
    // FUNCTIONAL still sends the IDFV header RevenueCat needs to validate receipts.
    deviceIdentifierCollectionMode: DEVICE_IDENTIFIER_COLLECTION_MODE.FUNCTIONAL,
  });
  if (config.debugLogs) void Purchases.setLogLevel(LOG_LEVEL.DEBUG);
  // Read by the webhook to fill Meta's extinfo, which requires the OS version.
  void Purchases.setAttributes({
    os_version: String(Platform.Version),
    app_version: Constants.expoConfig?.version ?? '',
    locale: Intl.DateTimeFormat().resolvedOptions().locale,
  });

  // Packages from the last getPlans() call, so purchase() can take a plain id.
  let packages = new Map<string, PurchasesPackage>();
  const toSnapshot = (info: CustomerInfo) => customerInfoToSnapshot(info, config.entitlementId);

  async function eligibility(productIds: string[]): Promise<Record<string, boolean | undefined>> {
    // Play returns only offers the user can take, so the check is iOS only.
    if (Platform.OS !== 'ios' || productIds.length === 0) return {};
    try {
      const result = await Purchases.checkTrialOrIntroductoryPriceEligibility(productIds);
      return Object.fromEntries(
        productIds.map((id) => {
          const status = result[id]?.status;
          // Unknown means "show the regular price", which is the safe reading.
          return [id, status === INTRO_ELIGIBILITY_STATUS.INTRO_ELIGIBILITY_STATUS_ELIGIBLE];
        }),
      );
    } catch {
      return Object.fromEntries(productIds.map((id) => [id, false]));
    }
  }

  return {
    kind: 'revenuecat',

    async getPlans(): Promise<Plan[]> {
      const offerings = await Purchases.getOfferings();
      const available = offerings.current?.availablePackages ?? [];
      packages = new Map(available.map((p) => [p.identifier, p]));
      const eligible = await eligibility(available.map((p) => p.product.identifier));
      return available.map((p) => toPlan(packageToPlanInput(p, eligible[p.product.identifier])));
    },

    async getEntitlement(): Promise<EntitlementSnapshot | null> {
      return toSnapshot(await Purchases.getCustomerInfo());
    },

    async purchase(planId: string): Promise<PurchaseOutcome> {
      const pkg = packages.get(planId);
      if (!pkg)
        return { status: 'failed', kind: 'unknown', message: 'That plan is no longer available. Pull to refresh.' };
      try {
        const result = await Purchases.purchasePackage(pkg);
        const snapshot = toSnapshot(result.customerInfo);
        return {
          status: 'purchased',
          snapshot,
          event: lifecycleForPurchase(pkg, result.transaction.transactionIdentifier, snapshot),
        };
      } catch (error) {
        if (!isPurchasesError(error)) throw error;
        const code = String(error.code);
        if (code === RC_ERROR.PURCHASE_CANCELLED) return { status: 'cancelled' };
        if (code === RC_ERROR.PAYMENT_PENDING) return { status: 'pending' };
        return { status: 'failed', kind: failureKind(error), message: error.message };
      }
    },

    async restore(): Promise<RestoreOutcome> {
      try {
        const snapshot = toSnapshot(await Purchases.restorePurchases());
        return snapshot?.isActive ? { status: 'restored', snapshot } : { status: 'nothing_to_restore' };
      } catch (error) {
        if (!isPurchasesError(error)) throw error;
        return { status: 'failed', kind: failureKind(error), message: error.message };
      }
    },

    onEntitlementChange(listener) {
      const handler = (info: CustomerInfo) => listener(toSnapshot(info));
      Purchases.addCustomerInfoUpdateListener(handler);
      return () => {
        Purchases.removeCustomerInfoUpdateListener(handler);
      };
    },

    async manageSubscriptions() {
      await Purchases.showManageSubscriptions();
    },

    async setAttributionIdentifiers({ fbAnonId, collectDeviceIdentifiers }: AttributionIdentifiers) {
      // RevenueCat's Meta integration needs $fbAnonId on every subscriber.
      if (fbAnonId) await Purchases.setFBAnonymousID(fbAnonId);
      // Reads IDFA/GAID, IP and IDFV. Only after the user allowed tracking.
      if (collectDeviceIdentifiers) await Purchases.collectDeviceIdentifiers();
    },
  };
}
