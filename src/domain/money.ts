/**
 * Money is formatted with Intl so currency symbols, separators and decimal
 * rules follow the store's currency, not the developer's locale.
 */

const cache = new Map<string, Intl.NumberFormat>();

function formatter(locale: string, currency: string, whole: boolean): Intl.NumberFormat {
  const key = `${locale}|${currency}|${whole}`;
  let fmt = cache.get(key);
  if (!fmt) {
    fmt = new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
      ...(whole ? { minimumFractionDigits: 0, maximumFractionDigits: 0 } : {}),
    });
    cache.set(key, fmt);
  }
  return fmt;
}

export function formatMoney(amount: number, currency: string, locale = 'en-US'): string {
  const whole = Number.isInteger(amount) && amount >= 100;
  return formatter(locale, currency, whole).format(amount);
}

/** Rounds down to the currency's minor unit so a derived price never overstates. */
export function floorToMinor(amount: number, currency: string): number {
  const digits =
    new Intl.NumberFormat('en-US', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits ?? 2;
  const factor = 10 ** digits;
  return Math.floor(amount * factor + 1e-9) / factor;
}
