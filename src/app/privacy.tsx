import { router } from 'expo-router';

import { PrivacyPromptScreen } from '@/features/privacy/PrivacyPromptScreen';

export default function Privacy() {
  return <PrivacyPromptScreen onDone={() => (router.canGoBack() ? router.back() : router.replace('/'))} />;
}
