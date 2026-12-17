import { router } from 'expo-router';

import { SettingsScreen } from '@/features/settings/SettingsScreen';

export default function Settings() {
  return (
    <SettingsScreen
      onClose={() => (router.canGoBack() ? router.back() : router.replace('/'))}
      onOpenPaywall={() => router.push('/paywall')}
      onOpenPrivacyPrompt={() => router.push('/privacy')}
    />
  );
}
