import { createDemoPurchasesService, type DemoPurchasesService } from '@/services/purchases/demo';

import { SubscriptionController } from '../subscriptionController';

const NOW = Date.UTC(2026, 11, 17, 12);

function setup(options: Parameters<typeof createDemoPurchasesService>[0] = {}) {
  const purchases = createDemoPurchasesService({ latencyMs: 0, now: () => NOW, ...options });
  const onPurchase = jest.fn().mockResolvedValue(undefined);
  const controller = new SubscriptionController({ purchases, onPurchase, now: () => NOW });
  return { purchases, onPurchase, controller };
}

async function ready(controller: SubscriptionController) {
  await controller.load();
  expect(controller.getState().phase).toBe('ready');
}

describe('SubscriptionController', () => {
  it('loads plans and preselects the annual trial', async () => {
    const { controller } = setup();
    await ready(controller);
    const state = controller.getState();
    expect(state.plans.map((p) => p.id)).toEqual(['$rc_annual', '$rc_monthly', '$rc_lifetime']);
    expect(state.selectedPlanId).toBe('$rc_annual');
    expect(state.entitlement.status).toBe('none');
  });

  it('starts a trial and reports it once', async () => {
    const { controller, onPurchase } = setup();
    await ready(controller);
    await expect(controller.purchase()).resolves.toBe(true);

    const state = controller.getState();
    expect(state.entitlement.status).toBe('trial');
    expect(state.notice).toMatchObject({ kind: 'success', title: 'Your trial has started' });
    expect(state.busy).toBeNull();
    expect(onPurchase).toHaveBeenCalledTimes(1);
    expect(onPurchase.mock.calls[0][0]).toMatchObject({ kind: 'trial_started', productId: 'cadence_pro_annual' });
  });

  it('treats a cancelled sheet as a non-event', async () => {
    const { controller, purchases, onPurchase } = setup();
    purchases.setScenario('cancel');
    await ready(controller);
    await expect(controller.purchase()).resolves.toBe(false);
    expect(controller.getState().notice).toBeNull();
    expect(onPurchase).not.toHaveBeenCalled();
  });

  it('explains a failure in plain words', async () => {
    const { controller, purchases } = setup();
    purchases.setScenario('fail');
    await ready(controller);
    await controller.purchase();
    expect(controller.getState().notice).toEqual({
      kind: 'error',
      title: 'Purchase not completed',
      message: 'The store could not finish this purchase. Please try again in a moment.',
    });
  });

  it('waits for Ask to Buy and unlocks when it is approved', async () => {
    const { controller, purchases } = setup();
    purchases.setScenario('pending');
    await ready(controller);
    await controller.purchase();
    expect(controller.getState().notice).toMatchObject({ kind: 'info', title: 'Waiting for approval' });
    expect(controller.getState().entitlement.status).toBe('none');

    (purchases as DemoPurchasesService).approvePending();
    expect(controller.getState().entitlement.status).toBe('trial');
    expect(controller.getState().notice).toMatchObject({ kind: 'success', title: 'You are on Pro' });
  });

  it('ignores a second purchase while one is in flight', async () => {
    const { controller, purchases } = setup();
    await ready(controller);
    const spy = jest.spyOn(purchases, 'purchase');
    await Promise.all([controller.purchase(), controller.purchase()]);
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('locks plan selection during a purchase', async () => {
    const { controller } = setup();
    await ready(controller);
    const pending = controller.purchase();
    controller.select('$rc_monthly');
    await pending;
    expect(controller.getState().selectedPlanId).toBe('$rc_annual');
  });

  it('keeps the purchase when attribution throws', async () => {
    const { controller, onPurchase } = setup();
    onPurchase.mockRejectedValueOnce(new Error('meta down'));
    await ready(controller);
    await expect(controller.purchase()).resolves.toBe(true);
    expect(controller.getState().entitlement.status).toBe('trial');
  });

  it('restores an existing purchase', async () => {
    const { controller } = setup({
      initial: {
        isActive: true,
        productId: 'cadence_pro_monthly',
        periodType: 'normal',
        willRenew: true,
        expiresAt: NOW + 86_400_000 * 20,
        billingIssueAt: null,
        store: 'test',
        isSandbox: true,
      },
    });
    await ready(controller);
    await expect(controller.restore()).resolves.toBe(true);
    expect(controller.getState().notice).toMatchObject({ title: 'Purchases restored' });
  });

  it('says so when there is nothing to restore', async () => {
    const { controller } = setup();
    await ready(controller);
    await expect(controller.restore()).resolves.toBe(false);
    expect(controller.getState().notice).toMatchObject({ kind: 'info', title: 'Nothing to restore' });
  });

  it('hides the trial once it has been used', async () => {
    const { controller } = setup();
    await ready(controller);
    await controller.purchase();
    await controller.load();
    expect(controller.getState().plans.every((p) => p.trial === null)).toBe(true);
  });

  it('reflects a refund pushed from the store', async () => {
    const { controller, purchases } = setup();
    await ready(controller);
    await controller.purchase();
    purchases.pushSnapshot({
      ...(await purchases.getEntitlement())!,
      refundedAt: NOW,
    });
    expect(controller.getState().entitlement.status).toBe('refunded');
  });

  it('surfaces a load failure', async () => {
    const { controller, purchases } = setup();
    jest.spyOn(purchases, 'getPlans').mockRejectedValueOnce(new Error('Offerings are not configured.'));
    await controller.load();
    expect(controller.getState()).toMatchObject({ phase: 'error', loadError: 'Offerings are not configured.' });
  });

  it('stops listening after dispose', async () => {
    const { controller, purchases } = setup();
    await ready(controller);
    controller.dispose();
    purchases.pushSnapshot(null);
    expect(controller.getState().entitlement.status).toBe('none');
  });
});
