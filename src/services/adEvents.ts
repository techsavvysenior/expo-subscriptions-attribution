import type { MetaEvent } from '@/domain/attribution';

/**
 * Device side of Meta measurement.
 *
 * Revenue events are not logged here by default. RevenueCat's Meta
 * integration (or the webhook in supabase/functions) sends them from the
 * server, which is the only place that sees trial conversions and renewals.
 * Meta does not document an SDK parameter that matches the Conversions API
 * event_id, so sending the same purchase from both sides would double count.
 */
export interface AdEventsService {
  readonly kind: 'meta' | 'memory';
  start(advertiserTrackingEnabled: boolean): Promise<void>;
  setAdvertiserTracking(enabled: boolean): Promise<void>;
  /** Meta's install id, needed by RevenueCat as $fbAnonId. */
  getAnonymousId(): Promise<string | null>;
  log(event: MetaEvent): Promise<void>;
}

export interface LoggedEvent {
  event: MetaEvent;
  at: number;
}

/** Records events instead of sending them. Used on web, in previews and in tests. */
export function createMemoryAdEvents(): AdEventsService & { logged: LoggedEvent[]; trackingEnabled: boolean } {
  const service = {
    kind: 'memory' as const,
    logged: [] as LoggedEvent[],
    trackingEnabled: false,
    async start(enabled: boolean) {
      service.trackingEnabled = enabled;
    },
    async setAdvertiserTracking(enabled: boolean) {
      service.trackingEnabled = enabled;
    },
    async getAnonymousId() {
      return 'XZ0000DEMO-ANON-ID';
    },
    async log(event: MetaEvent) {
      service.logged.push({ event, at: Date.now() });
    },
  };
  return service;
}
