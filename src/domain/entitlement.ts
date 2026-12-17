/**
 * Entitlement state as the UI needs it.
 *
 * Adapters produce an `EntitlementSnapshot` from whatever the store SDK
 * returns; `resolveEntitlement` turns it into one status the screens can
 * switch on. Keeping this pure means every edge (grace period, refunds,
 * cancelled-but-still-paid) is covered by unit tests, not by manual QA.
 */

export type EntitlementStatus = 'none' | 'trial' | 'active' | 'cancelled' | 'grace' | 'expired' | 'refunded';

export type Store = 'app_store' | 'play_store' | 'stripe' | 'promotional' | 'test' | 'other';

export interface EntitlementSnapshot {
  isActive: boolean;
  productId: string;
  periodType: 'trial' | 'intro' | 'normal' | 'prepaid';
  willRenew: boolean;
  expiresAt: number | null;
  billingIssueAt: number | null;
  refundedAt?: number | null;
  store: Store;
  isSandbox: boolean;
}

export interface Entitlement {
  status: EntitlementStatus;
  snapshot: EntitlementSnapshot | null;
}

export const NO_ENTITLEMENT: Entitlement = { status: 'none', snapshot: null };

export function resolveEntitlement(snapshot: EntitlementSnapshot | null, now: number): Entitlement {
  if (!snapshot) return NO_ENTITLEMENT;
  if (snapshot.refundedAt) return { status: 'refunded', snapshot };

  const lapsed = snapshot.expiresAt !== null && snapshot.expiresAt <= now;
  if (!snapshot.isActive || lapsed) return { status: 'expired', snapshot };

  // A billing issue on an active entitlement means the store granted a grace period.
  if (snapshot.billingIssueAt !== null) return { status: 'grace', snapshot };
  if (snapshot.periodType === 'trial') return { status: 'trial', snapshot };
  if (!snapshot.willRenew && snapshot.expiresAt !== null) return { status: 'cancelled', snapshot };
  return { status: 'active', snapshot };
}

export function hasAccess(entitlement: Entitlement): boolean {
  switch (entitlement.status) {
    case 'trial':
    case 'active':
    case 'cancelled':
    case 'grace':
      return true;
    default:
      return false;
  }
}

export type Tone = 'neutral' | 'positive' | 'attention' | 'critical';

export interface EntitlementSummary {
  title: string;
  detail: string;
  tone: Tone;
  /** What the primary action on the status card should do. */
  action: 'upgrade' | 'manage' | 'fix_payment' | 'resubscribe';
}

export interface SummaryOptions {
  now: number;
  locale?: string;
  timeZone?: string;
}

function day(ms: number, { locale = 'en-US', timeZone }: SummaryOptions): string {
  return new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric', timeZone }).format(ms);
}

/** Whole days left, rounded, so a trial bought seconds ago still reads "7 days". */
function daysUntil(ms: number, now: number): number {
  return Math.max(0, Math.round((ms - now) / 86_400_000));
}

export function summarize(entitlement: Entitlement, options: SummaryOptions): EntitlementSummary {
  const s = entitlement.snapshot;
  switch (entitlement.status) {
    case 'none':
      return { title: 'Free plan', detail: 'Upgrade to unlock every routine.', tone: 'neutral', action: 'upgrade' };
    case 'trial': {
      const end = s?.expiresAt;
      if (!end) return { title: 'Free trial', detail: 'Your trial is active.', tone: 'positive', action: 'manage' };
      const left = daysUntil(end, options.now);
      const when = left <= 1 ? 'tomorrow' : `in ${left} days`;
      return s.willRenew
        ? {
            title: 'Free trial',
            detail: `Converts to Pro ${when}, on ${day(end, options)}.`,
            tone: 'positive',
            action: 'manage',
          }
        : {
            title: 'Free trial',
            detail: `Ends ${day(end, options)}. Renewal is off.`,
            tone: 'attention',
            action: 'manage',
          };
    }
    case 'active':
      return {
        title: 'Pro',
        detail: s?.expiresAt ? `Renews ${day(s.expiresAt, options)}.` : 'Lifetime access.',
        tone: 'positive',
        action: 'manage',
      };
    case 'cancelled':
      return {
        title: 'Pro',
        detail: `Access until ${day(s!.expiresAt!, options)}. Renewal is off.`,
        tone: 'attention',
        action: 'resubscribe',
      };
    case 'grace':
      return {
        title: 'Payment issue',
        detail: s?.expiresAt
          ? `Update your payment method by ${day(s.expiresAt, options)} to keep Pro.`
          : 'Update your payment method to keep Pro.',
        tone: 'critical',
        action: 'fix_payment',
      };
    case 'expired':
      return {
        title: 'Pro has ended',
        detail: 'Resubscribe to pick up where you left off.',
        tone: 'neutral',
        action: 'resubscribe',
      };
    case 'refunded':
      return {
        title: 'Refunded',
        detail: 'This purchase was refunded and Pro was removed.',
        tone: 'neutral',
        action: 'upgrade',
      };
  }
}
