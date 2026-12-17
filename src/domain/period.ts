/**
 * ISO 8601 durations as the stores report them (P1W, P1M, P1Y, P7D, P3D).
 *
 * Only the units Apple and Google actually use for subscriptions and intro
 * offers are supported. Anything else is rejected rather than guessed.
 */

export type PeriodUnit = 'day' | 'week' | 'month' | 'year';

export interface Period {
  unit: PeriodUnit;
  count: number;
}

const UNITS: Record<string, PeriodUnit> = { D: 'day', W: 'week', M: 'month', Y: 'year' };

export function parsePeriod(iso: string | null | undefined): Period | null {
  if (!iso) return null;
  const match = /^P(\d+)([DWMY])$/.exec(iso.trim().toUpperCase());
  if (!match) return null;
  const count = Number(match[1]);
  const unit = UNITS[match[2]!];
  if (!unit || !Number.isInteger(count) || count <= 0) return null;
  return { unit, count };
}

/** Calendar days covered by a period, used for trial timelines. */
export function periodInDays(period: Period): number {
  switch (period.unit) {
    case 'day':
      return period.count;
    case 'week':
      return period.count * 7;
    case 'month':
      return period.count * 30;
    case 'year':
      return period.count * 365;
  }
}

/** How many of this period fit in a year, for comparing plans on one scale. */
export function periodsPerYear(period: Period): number {
  switch (period.unit) {
    case 'day':
      return 365 / period.count;
    case 'week':
      return 52 / period.count;
    case 'month':
      return 12 / period.count;
    case 'year':
      return 1 / period.count;
  }
}

export function describePeriod(period: Period): string {
  if (period.count === 1) return period.unit;
  return `${period.count} ${period.unit}s`;
}

/** "7-day", "1-month", "2-week" for trial copy. */
export function periodAdjective(period: Period): string {
  return `${period.count}-${period.unit}`;
}
