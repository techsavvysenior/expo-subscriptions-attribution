/**
 * App Tracking Transparency policy.
 *
 * iOS shows the system prompt once per install. If it is shown at the wrong
 * moment (first launch, in the middle of a purchase) most people decline and
 * the app never gets a second chance. These rules decide when the app's own
 * explainer screen may appear, and what attribution is allowed to send.
 *
 * Apple's guidelines allow one action on that explainer, the one that opens
 * the system alert, so there is no "Not now" to remember. Timing is the only
 * lever, which is why it is decided here and tested.
 */

export type TrackingStatus = 'unavailable' | 'not-determined' | 'denied' | 'restricted' | 'authorized';

export interface ConsentContext {
  status: TrackingStatus;
  /** Completed sessions before this one. */
  sessionCount: number;
  /** The user just finished something worth keeping (a routine, a streak). */
  atValueMoment: boolean;
  /** Paywall, checkout or any purchase sheet is on screen. */
  inPurchaseFlow: boolean;
}

export const MIN_SESSIONS_BEFORE_ASK = 1;

export type PromptDecision =
  | { show: true }
  | { show: false; reason: 'decided' | 'unavailable' | 'first-session' | 'purchase-flow' | 'no-value-yet' };

export function shouldShowExplainer(ctx: ConsentContext): PromptDecision {
  if (ctx.status === 'unavailable') return { show: false, reason: 'unavailable' };
  if (ctx.status !== 'not-determined') return { show: false, reason: 'decided' };
  if (ctx.inPurchaseFlow) return { show: false, reason: 'purchase-flow' };
  if (ctx.sessionCount < MIN_SESSIONS_BEFORE_ASK) return { show: false, reason: 'first-session' };
  if (!ctx.atValueMoment) return { show: false, reason: 'no-value-yet' };
  return { show: true };
}

/**
 * What the app is allowed to attach to ad events for a given status.
 * Android has no ATT, so `unavailable` on Android means the advertising ID
 * rules of Google Play apply instead and the device-level setting decides.
 */
export interface TrackingPermissions {
  /** Value for Meta's advertiser_tracking_enabled flag. */
  advertiserTrackingEnabled: boolean;
  /** May the IDFA or advertising ID be collected and forwarded. */
  mayCollectAdvertisingId: boolean;
}

export function trackingPermissions(status: TrackingStatus, platform: 'ios' | 'android' | 'web'): TrackingPermissions {
  if (platform === 'ios') {
    const ok = status === 'authorized';
    return { advertiserTrackingEnabled: ok, mayCollectAdvertisingId: ok };
  }
  if (platform === 'android') {
    // Google Play's advertising ID honours the user's device setting on its own.
    return { advertiserTrackingEnabled: true, mayCollectAdvertisingId: status !== 'denied' };
  }
  return { advertiserTrackingEnabled: false, mayCollectAdvertisingId: false };
}

/** After a decision, the only way to change it is the system Settings app. */
export function settingsCopy(status: TrackingStatus): string {
  switch (status) {
    case 'authorized':
      return 'Allowed. You can turn this off anytime in Settings.';
    case 'denied':
      return 'Not allowed. Ads are less relevant, and nothing else changes. You can change this in Settings.';
    case 'restricted':
      return 'Restricted by a device policy, such as Screen Time or a work profile.';
    case 'not-determined':
      return 'Not asked yet.';
    case 'unavailable':
      return 'Not used on this device.';
  }
}
