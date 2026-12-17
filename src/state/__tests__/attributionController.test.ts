import type { LifecycleEvent } from '@/domain/attribution';
import type { PurchaseEventsChannel } from '@/config';
import { createMemoryAdEvents } from '@/services/adEvents';
import { createDemoPurchasesService } from '@/services/purchases/demo';
import { createDemoTrackingService } from '@/services/tracking';
import { createMemoryStore } from '@/lib/storage';

import { AttributionController } from '../attributionController';

const NOW = 1_800_000_000_000;

function setup({
  channel = 'device' as PurchaseEventsChannel,
  platform = 'ios' as const,
  tracking = createDemoTrackingService(),
  store = createMemoryStore(),
} = {}) {
  const adEvents = createMemoryAdEvents();
  const purchases = createDemoPurchasesService({ latencyMs: 0 });
  const identify = jest.spyOn(purchases, 'setAttributionIdentifiers');
  const controller = new AttributionController({
    tracking,
    adEvents,
    purchases,
    store,
    platform,
    channel,
    now: () => NOW,
  });
  return { controller, adEvents, identify, tracking, store };
}

const trial: LifecycleEvent = {
  kind: 'trial_started',
  transactionId: '2000000812345678',
  productId: 'cadence_pro_annual',
  currency: 'USD',
  price: 59.99,
};

describe('AttributionController', () => {
  it('starts Meta with tracking off and keeps device ids back until consent', async () => {
    const { controller, adEvents, identify } = setup();
    await controller.start();
    expect(adEvents.trackingEnabled).toBe(false);
    expect(identify).toHaveBeenCalledWith({ fbAnonId: 'XZ0000DEMO-ANON-ID', collectDeviceIdentifiers: false });
  });

  it('turns tracking on and shares identifiers after the user allows it', async () => {
    const { controller, adEvents, identify } = setup();
    await controller.start();
    await expect(controller.requestTracking()).resolves.toBe('authorized');
    expect(adEvents.trackingEnabled).toBe(true);
    expect(identify).toHaveBeenLastCalledWith({ fbAnonId: 'XZ0000DEMO-ANON-ID', collectDeviceIdentifiers: true });
  });

  it('keeps tracking off when the user declines', async () => {
    const tracking = createDemoTrackingService();
    tracking.answer = 'denied';
    const { controller, adEvents } = setup({ tracking });
    await controller.start();
    await controller.requestTracking();
    expect(controller.getState().tracking).toBe('denied');
    expect(adEvents.trackingEnabled).toBe(false);
  });

  it('logs a device-channel purchase once per transaction', async () => {
    const { controller, adEvents } = setup();
    await controller.start();
    await controller.onPurchase(trial);
    await controller.onPurchase(trial);
    expect(adEvents.logged).toHaveLength(1);
    expect(adEvents.logged[0]!.event).toMatchObject({
      name: 'StartTrial',
      eventId: 'StartTrial:2000000812345678',
      valueToSum: 0,
      advertiserTrackingEnabled: false,
    });
    expect(controller.getState().records.map((r) => r.sent)).toEqual([false, true]);
  });

  it('remembers sent ids across launches', async () => {
    const store = createMemoryStore();
    const first = setup({ store });
    await first.controller.start();
    await first.controller.onPurchase(trial);

    const second = setup({ store });
    await second.controller.start();
    await second.controller.onPurchase(trial);
    expect(second.adEvents.logged).toHaveLength(0);
  });

  it('only records on the server channel', async () => {
    const { controller, adEvents } = setup({ channel: 'server' });
    await controller.start();
    const record = await controller.onPurchase(trial);
    expect(adEvents.logged).toHaveLength(0);
    expect(record).toMatchObject({ channel: 'server', eventId: 'StartTrial:2000000812345678' });
  });

  it('ignores refunds, which have no Meta standard event', async () => {
    const { controller } = setup();
    await controller.start();
    await expect(controller.onPurchase({ ...trial, kind: 'refund' })).resolves.toBeNull();
  });

  describe('explainer', () => {
    it('waits for a second session', async () => {
      const { controller } = setup();
      await controller.start();
      expect(controller.explainerDecision({ atValueMoment: true, inPurchaseFlow: false })).toEqual({
        show: false,
        reason: 'first-session',
      });
    });

    it('shows at a value moment on a later session, and never once decided', async () => {
      const store = createMemoryStore({ 'cadence.sessions': '2' });
      const { controller } = setup({ store });
      await controller.start();
      expect(controller.explainerDecision({ atValueMoment: true, inPurchaseFlow: false })).toEqual({ show: true });
      await controller.requestTracking();
      expect(controller.explainerDecision({ atValueMoment: true, inPurchaseFlow: false })).toEqual({
        show: false,
        reason: 'decided',
      });
    });

    it('never applies on Android', async () => {
      const store = createMemoryStore({ 'cadence.sessions': '5' });
      const tracking = createDemoTrackingService('unavailable');
      const { controller } = setup({ store, tracking, platform: 'android' as never });
      await controller.start();
      expect(controller.explainerDecision({ atValueMoment: true, inPurchaseFlow: false }).show).toBe(false);
    });
  });
});
