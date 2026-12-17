import { screen, userEvent, waitFor } from '@testing-library/react-native';

import { PaywallScreen } from '@/features/paywall/PaywallScreen';
import { renderWithServices } from '@/test/render';

async function openPaywall() {
  const onClose = jest.fn();
  const result = await renderWithServices(<PaywallScreen onClose={onClose} />);
  await screen.findByTestId('plan-$rc_annual');
  return { ...result, onClose, user: userEvent.setup() };
}

describe('PaywallScreen', () => {
  it('leads with the annual trial and its renewal terms', async () => {
    await openPaywall();
    expect(screen.getByTestId('plan-$rc_annual')).toBeSelected();
    expect(screen.getByText('Save 61%')).toBeOnTheScreen();
    expect(screen.getByText('$1.15/week')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Start 7-day free trial' })).toBeOnTheScreen();
    expect(screen.getByTestId('renewal-terms')).toHaveTextContent(/Free for 7 days, then \$59\.99 per year\./);
  });

  it('spells out the trial as dates', async () => {
    await openPaywall();
    expect(screen.getByText('Today')).toBeOnTheScreen();
    expect(screen.getByText('Last day to cancel if Cadence is not for you.')).toBeOnTheScreen();
    expect(screen.getByText('Your plan starts at $59.99.')).toBeOnTheScreen();
  });

  it('switches the button and terms with the plan', async () => {
    const { user } = await openPaywall();
    await user.press(screen.getByTestId('plan-$rc_monthly'));
    expect(screen.getByRole('button', { name: 'Subscribe' })).toBeOnTheScreen();
    expect(screen.getByTestId('renewal-terms')).toHaveTextContent(/^\$12\.99 per month\./);
    expect(screen.queryByText('Last day to cancel if Cadence is not for you.')).toBeNull();

    await user.press(screen.getByTestId('plan-$rc_lifetime'));
    expect(screen.getByRole('button', { name: 'Unlock for life' })).toBeOnTheScreen();
  });

  it('starts the trial, records the event and closes', async () => {
    const { user, services, onClose } = await openPaywall();
    await user.press(screen.getByTestId('purchase'));
    expect(await screen.findByText('Your trial has started')).toBeOnTheScreen();
    expect(services.attribution.getState().records[0]).toMatchObject({ name: 'StartTrial', value: 0 });
    await waitFor(() => expect(onClose).toHaveBeenCalled(), { timeout: 2500 });
  });

  it('stays quiet when the store sheet is cancelled', async () => {
    const { user, purchases, onClose } = await openPaywall();
    purchases.setScenario('cancel');
    await user.press(screen.getByTestId('purchase'));
    await waitFor(() => expect(screen.getByTestId('purchase')).toBeEnabled());
    expect(screen.queryByRole('alert')).toBeNull();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('shows a readable error when the store fails', async () => {
    const { user, purchases } = await openPaywall();
    purchases.setScenario('fail');
    await user.press(screen.getByTestId('purchase'));
    expect(await screen.findByText('Purchase not completed')).toBeOnTheScreen();
    expect(
      screen.getByText('The store could not finish this purchase. Please try again in a moment.'),
    ).toBeOnTheScreen();
  });

  it('reports nothing to restore', async () => {
    const { user } = await openPaywall();
    await user.press(screen.getByRole('button', { name: 'Restore' }));
    expect(await screen.findByText('Nothing to restore')).toBeOnTheScreen();
  });
});
