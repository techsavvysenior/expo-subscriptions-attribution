import { type LifecycleEvent, type MetaEventName, SentEventLedger, toMetaEvent } from '@/domain/attribution';
import {
  type ConsentContext,
  type PromptDecision,
  shouldShowExplainer,
  type TrackingStatus,
  trackingPermissions,
} from '@/domain/consent';
import type { PurchaseEventsChannel } from '@/config';
import type { AdEventsService } from '@/services/adEvents';
import type { PurchasesService } from '@/services/purchases/types';
import type { TrackingService } from '@/services/tracking';
import { getJson, type KeyValueStore, setJson } from '@/lib/storage';

const KEYS = {
  sessions: 'cadence.sessions',
  sentIds: 'cadence.meta.sentIds',
} as const;

export interface AttributionRecord {
  name: MetaEventName;
  eventId: string;
  value: number;
  currency: string;
  channel: PurchaseEventsChannel;
  /** false when this device already reported the same event id. */
  sent: boolean;
  at: number;
}

export interface AttributionState {
  tracking: TrackingStatus;
  records: AttributionRecord[];
}

export interface AttributionDeps {
  tracking: TrackingService;
  adEvents: AdEventsService | null;
  purchases: PurchasesService;
  store: KeyValueStore;
  platform: 'ios' | 'android' | 'web';
  channel: PurchaseEventsChannel;
  now?: () => number;
}

/**
 * Owns consent and everything that leaves the device for ad measurement.
 * Nothing is sent before `start()` has read the current ATT status, and
 * identifiers reach RevenueCat only after the user allowed tracking.
 */
export class AttributionController {
  private state: AttributionState = { tracking: 'not-determined', records: [] };
  private readonly listeners = new Set<() => void>();
  private ledger = new SentEventLedger();
  private sessionCount = 0;
  private readonly now: () => number;

  constructor(private readonly deps: AttributionDeps) {
    this.now = deps.now ?? Date.now;
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getState = () => this.state;

  private set(patch: Partial<AttributionState>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((l) => l());
  }

  private permissions(status = this.state.tracking) {
    return trackingPermissions(status, this.deps.platform);
  }

  async start(): Promise<void> {
    const { store } = this.deps;
    const [sessions, sentIds, tracking] = await Promise.all([
      getJson<number>(store, KEYS.sessions, 0),
      getJson<string[]>(store, KEYS.sentIds, []),
      this.deps.tracking.getStatus(),
    ]);
    this.sessionCount = sessions;
    this.ledger = new SentEventLedger(200, sentIds);
    await setJson(store, KEYS.sessions, sessions + 1);
    this.set({ tracking });

    const permissions = this.permissions(tracking);
    await this.deps.adEvents?.start(permissions.advertiserTrackingEnabled);
    await this.shareIdentifiers();
  }

  explainerDecision(moment: Pick<ConsentContext, 'atValueMoment' | 'inPurchaseFlow'>): PromptDecision {
    return shouldShowExplainer({ status: this.state.tracking, sessionCount: this.sessionCount, ...moment });
  }

  /** Called by the explainer's only button. The system alert follows right away. */
  async requestTracking(): Promise<TrackingStatus> {
    const tracking = await this.deps.tracking.request();
    this.set({ tracking });
    await this.deps.adEvents?.setAdvertiserTracking(this.permissions(tracking).advertiserTrackingEnabled);
    await this.shareIdentifiers();
    return tracking;
  }

  async refreshTracking(): Promise<void> {
    const tracking = await this.deps.tracking.getStatus();
    if (tracking !== this.state.tracking) {
      this.set({ tracking });
      await this.deps.adEvents?.setAdvertiserTracking(this.permissions(tracking).advertiserTrackingEnabled);
    }
  }

  openSettings(): Promise<void> {
    return this.deps.tracking.openSettings();
  }

  private async shareIdentifiers(): Promise<void> {
    const fbAnonId = (await this.deps.adEvents?.getAnonymousId()) ?? null;
    await this.deps.purchases.setAttributionIdentifiers({
      fbAnonId,
      collectDeviceIdentifiers: this.permissions().mayCollectAdvertisingId,
    });
  }

  /**
   * Records a completed purchase. On the device channel it is logged to Meta
   * once per transaction. On the server channel it is only recorded, so the
   * diagnostics screen shows the event id to look for in Events Manager.
   */
  async onPurchase(lifecycle: LifecycleEvent): Promise<AttributionRecord | null> {
    const event = toMetaEvent(lifecycle, this.permissions());
    if (!event) return null;
    const fresh = this.ledger.record(event.eventId);
    const shouldLog = fresh && this.deps.channel === 'device' && this.deps.adEvents !== null;
    if (shouldLog) await this.deps.adEvents!.log(event);
    if (fresh) await setJson(this.deps.store, KEYS.sentIds, this.ledger.snapshot());

    const record: AttributionRecord = {
      name: event.name,
      eventId: event.eventId,
      value: event.valueToSum,
      currency: event.params.fb_currency,
      channel: this.deps.channel,
      sent: fresh,
      at: this.now(),
    };
    this.set({ records: [record, ...this.state.records].slice(0, 20) });
    return record;
  }
}
