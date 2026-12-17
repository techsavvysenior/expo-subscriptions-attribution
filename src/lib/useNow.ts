import { useEffect, useState } from 'react';

/**
 * The current time, refreshed once a minute so "in 3 days" copy stays true
 * on a screen left open overnight. Pass `fixed` to pin it in tests.
 */
export function useNow(fixed?: number, intervalMs = 60_000): number {
  const [now, setNow] = useState(() => fixed ?? Date.now());
  useEffect(() => {
    if (fixed !== undefined) return;
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [fixed, intervalMs]);
  return fixed ?? now;
}
