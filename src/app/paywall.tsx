import { router } from 'expo-router';
import { useCallback } from 'react';

import { PaywallScreen } from '@/features/paywall/PaywallScreen';

export default function Paywall() {
  const close = useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }, []);
  return <PaywallScreen onClose={close} />;
}
