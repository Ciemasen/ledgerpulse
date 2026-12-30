export type QuotaHealth = 'healthy' | 'warning' | 'overage';

const currencyFormatter = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const integerFormatter = new Intl.NumberFormat('en-US', {
  maximumFractionDigits: 0,
});

export function formatCurrencyCents(cents: number | null | undefined): string {
  const safe = Number.isFinite(cents ?? NaN) ? (cents as number) : 0;
  return currencyFormatter.format(safe / 100);
}

export function formatNumber(value: number | null | undefined): string {
  const safe = Number.isFinite(value ?? NaN) ? (value as number) : 0;
  return integerFormatter.format(safe);
}

export function formatCompactNumber(value: number | null | undefined): string {
  const safe = Number.isFinite(value ?? NaN) ? (value as number) : 0;
  if (Math.abs(safe) >= 1_000_000) {
    return `${(safe / 1_000_000).toFixed(1)}M`;
  }
  if (Math.abs(safe) >= 10_000) {
    return `${(safe / 1_000).toFixed(1)}k`;
  }
  return integerFormatter.format(safe);
}

export function computeQuotaPercent(used: number, included: number): number {
  if (!Number.isFinite(included) || included <= 0) {
    return used > 0 ? 100 : 0;
  }
  const safeUsed = Math.max(0, Number.isFinite(used) ? used : 0);
  return Math.round((safeUsed / included) * 1000) / 10;
}

export function getQuotaHealth(percent: number): QuotaHealth {
  if (percent >= 100) {
    return 'overage';
  }
  if (percent >= 75) {
    return 'warning';
  }
  return 'healthy';
}

export function clampBarPercent(percent: number): number {
  if (!Number.isFinite(percent) || percent < 0) {
    return 0;
  }
  return Math.min(100, percent);
}

export function formatShortDate(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    return iso;
  }
  return parsed.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

export function formatTimestamp(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    return iso;
  }
  return parsed.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
