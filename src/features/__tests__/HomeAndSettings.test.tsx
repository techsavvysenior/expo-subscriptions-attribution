import { screen, userEvent, waitFor } from '@testing-library/react-native';

import { HomeScreen } from '@/features/home/HomeScreen';
import { PrivacyPromptScreen } from '@/features/privacy/PrivacyPromptScreen';
import { SettingsScreen } from '@/features/settings/SettingsScreen';
import { renderWithServices, TEST_NOW } from '@/test/render';

describe('HomeScreen', () => {
  function props() {
    return {
      onOpenPaywall: jest.fn(),
      onOpenSettings: jest.fn(),
      onOpenPrivacyPrompt: jest.fn(),
      now: TEST_NOW,
    };
  }

  it('sends locked routines to the paywall', async () => {
    const p = props();
    await renderWithServices(<HomeScreen {...p} />);
    await userEvent.setup().press(await screen.findByTestId('routine-walk'));
    expect(p.onOpenPaywall).toHaveBeenCalled();
  });

  it('asks about ad tracking only after a routine is finished', async () => {
    jest.useFakeTimers();
    const p = props();
    const { services } = await renderWithServices(<HomeScreen {...p} />);
    await waitFor(() => expect(services.attribution.getState().tracking).toBe('not-determined'));
    const user = userEvent.setup();
    expect(p.onOpenPrivacyPrompt).not.toHaveBeenCalled();
    await user.press(screen.getByTestId('routine-focus'));
    jest.advanceTimersByTime(700);
    expect(p.onOpenPrivacyPrompt).toHaveBeenCalledTimes(1);
    jest.useRealTimers();
  });

  it('shows Pro status after a purchase', async () => {
    const { services } = await renderWithServices(<HomeScreen {...props()} />);
    await screen.findByTestId('see-plans');
    await services.subscription.purchase();
    expect(await screen.findByText(/Converts to Pro in 7 days/)).toBeOnTheScreen();
    expect(screen.queryByTestId('see-plans')).toBeNull();
  });
});

describe('PrivacyPromptScreen', () => {
  it('only shows the system prompt after Continue', async () => {
    const onDone = jest.fn();
    const { tracking, services } = await renderWithServices(<PrivacyPromptScreen onDone={onDone} />);
    const request = jest.spyOn(tracking, 'request');
    expect(request).not.toHaveBeenCalled();
    await userEvent.setup().press(screen.getByTestId('att-continue'));
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(request).toHaveBeenCalledTimes(1);
    expect(services.attribution.getState().tracking).toBe('authorized');
  });

  it('offers a single action, as Apple requires', async () => {
    await renderWithServices(<PrivacyPromptScreen onDone={jest.fn()} />);
    expect(screen.getAllByRole('button').map((b) => b.props.accessibilityLabel)).toEqual(['Continue']);
  });
});

describe('SettingsScreen', () => {
  function props() {
    return { onClose: jest.fn(), onOpenPaywall: jest.fn(), onOpenPrivacyPrompt: jest.fn(), now: TEST_NOW };
  }

  it('offers plans to a free user', async () => {
    const p = props();
    await renderWithServices(<SettingsScreen {...p} />);
    expect(await screen.findByText('Free plan')).toBeOnTheScreen();
    await userEvent.setup().press(screen.getByTestId('subscription-action'));
    expect(p.onOpenPaywall).toHaveBeenCalled();
  });

  it('asks for a payment fix during a billing grace period', async () => {
    const { services, purchases } = await renderWithServices(<SettingsScreen {...props()} />);
    await screen.findByText('Free plan');
    await services.subscription.purchase();
    purchases.pushSnapshot({ ...(await purchases.getEntitlement())!, billingIssueAt: TEST_NOW });
    expect(await screen.findByText('Payment issue')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Update payment method' })).toBeOnTheScreen();
  });

  it('lists the event id the server will send', async () => {
    const { services } = await renderWithServices(<SettingsScreen {...props()} />);
    await screen.findByText('Free plan');
    await services.subscription.purchase();
    expect(await screen.findByText('StartTrial · 0.00 USD')).toBeOnTheScreen();
    expect(screen.getByText('Server')).toBeOnTheScreen();
  });

  it('opens the explainer while tracking is undecided', async () => {
    const p = props();
    const { services } = await renderWithServices(<SettingsScreen {...p} />);
    await waitFor(() => expect(services.attribution.getState().tracking).toBe('not-determined'));
    await userEvent.setup().press(screen.getByTestId('tracking-row'));
    expect(p.onOpenPrivacyPrompt).toHaveBeenCalled();
  });
});
