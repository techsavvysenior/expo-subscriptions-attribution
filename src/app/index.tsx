import { router } from 'expo-router';

import { HomeScreen } from '@/features/home/HomeScreen';

export default function Home() {
  return (
    <HomeScreen
      onOpenPaywall={() => router.push('/paywall')}
      onOpenSettings={() => router.push('/settings')}
      onOpenPrivacyPrompt={() => router.push('/privacy')}
    />
  );
}
