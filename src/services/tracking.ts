import { Linking, Platform } from 'react-native';
import {
  getTrackingPermissionsAsync,
  PermissionStatus,
  requestTrackingPermissionsAsync,
} from 'expo-tracking-transparency';

import type { TrackingStatus } from '@/domain/consent';

export interface TrackingService {
  getStatus(): Promise<TrackingStatus>;
  /** Shows the system prompt. iOS shows it at most once per install. */
  request(): Promise<TrackingStatus>;
  openSettings(): Promise<void>;
}

function fromPermission(status: PermissionStatus, canAskAgain: boolean): TrackingStatus {
  switch (status) {
    case PermissionStatus.GRANTED:
      return 'authorized';
    case PermissionStatus.UNDETERMINED:
      return 'not-determined';
    case PermissionStatus.DENIED:
      // A denial the user never saw comes from a device policy such as Screen Time.
      return canAskAgain ? 'not-determined' : 'denied';
  }
}

export function createTrackingService(): TrackingService {
  // ATT exists on iOS only. expo-tracking-transparency reports "granted" on Android,
  // which would be misleading here, so other platforms are reported as unavailable.
  if (Platform.OS !== 'ios') {
    return {
      getStatus: async () => 'unavailable',
      request: async () => 'unavailable',
      openSettings: () => Linking.openSettings(),
    };
  }
  return {
    async getStatus() {
      const { status, canAskAgain } = await getTrackingPermissionsAsync();
      return fromPermission(status, canAskAgain);
    },
    async request() {
      const { status, canAskAgain } = await requestTrackingPermissionsAsync();
      return fromPermission(status, canAskAgain);
    },
    openSettings: () => Linking.openSettings(),
  };
}

/** For previews and tests. Behaves like a fresh iOS install. */
export function createDemoTrackingService(initial: TrackingStatus = 'not-determined'): TrackingService & {
  answer: 'authorized' | 'denied';
} {
  let status = initial;
  const service = {
    answer: 'authorized' as 'authorized' | 'denied',
    async getStatus() {
      return status;
    },
    async request() {
      if (status === 'not-determined') status = service.answer;
      return status;
    },
    async openSettings() {},
  };
  return service;
}
