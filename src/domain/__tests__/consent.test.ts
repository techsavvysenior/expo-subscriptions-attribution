import { type ConsentContext, settingsCopy, shouldShowExplainer, trackingPermissions } from '../consent';

function ctx(overrides: Partial<ConsentContext> = {}): ConsentContext {
  return {
    status: 'not-determined',
    sessionCount: 3,
    atValueMoment: true,
    inPurchaseFlow: false,
    ...overrides,
  };
}

describe('shouldShowExplainer', () => {
  it('shows at a value moment after the first session', () => {
    expect(shouldShowExplainer(ctx())).toEqual({ show: true });
  });

  it.each<[string, Partial<ConsentContext>, string]>([
    ['already authorized', { status: 'authorized' }, 'decided'],
    ['already denied', { status: 'denied' }, 'decided'],
    ['restricted by policy', { status: 'restricted' }, 'decided'],
    ['not iOS', { status: 'unavailable' }, 'unavailable'],
    ['during checkout', { inPurchaseFlow: true }, 'purchase-flow'],
    ['first launch', { sessionCount: 0 }, 'first-session'],
    ['nothing done yet', { atValueMoment: false }, 'no-value-yet'],
  ])('holds back when %s', (_label, overrides, reason) => {
    expect(shouldShowExplainer(ctx(overrides))).toEqual({ show: false, reason });
  });

  it('never interrupts a purchase, even at a value moment', () => {
    expect(shouldShowExplainer(ctx({ inPurchaseFlow: true, atValueMoment: true }))).toMatchObject({ show: false });
  });
});

describe('trackingPermissions', () => {
  it('only enables tracking on iOS when authorized', () => {
    expect(trackingPermissions('authorized', 'ios')).toEqual({
      advertiserTrackingEnabled: true,
      mayCollectAdvertisingId: true,
    });
    for (const status of ['denied', 'restricted', 'not-determined'] as const) {
      expect(trackingPermissions(status, 'ios')).toEqual({
        advertiserTrackingEnabled: false,
        mayCollectAdvertisingId: false,
      });
    }
  });

  it('leaves the advertising ID to the device setting on Android', () => {
    expect(trackingPermissions('unavailable', 'android').mayCollectAdvertisingId).toBe(true);
    expect(trackingPermissions('denied', 'android').mayCollectAdvertisingId).toBe(false);
  });

  it('sends nothing from web', () => {
    expect(trackingPermissions('authorized', 'web')).toEqual({
      advertiserTrackingEnabled: false,
      mayCollectAdvertisingId: false,
    });
  });
});

describe('settingsCopy', () => {
  it('points to Settings after a decision', () => {
    expect(settingsCopy('denied')).toContain('Settings');
    expect(settingsCopy('authorized')).toContain('Settings');
  });
});
