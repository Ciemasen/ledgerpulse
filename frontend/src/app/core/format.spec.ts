import { describe, expect, it } from 'vitest';
import {
  clampBarPercent,
  computeQuotaPercent,
  formatCompactNumber,
  formatCurrencyCents,
  formatNumber,
  getQuotaHealth,
} from './format';

describe('format utilities', () => {
  it('formats cents to USD currency strings accurately', () => {
    expect(formatCurrencyCents(0)).toBe('$0.00');
    expect(formatCurrencyCents(49000)).toBe('$490.00');
    expect(formatCurrencyCents(124575)).toBe('$1,245.75');
    expect(formatCurrencyCents(null)).toBe('$0.00');
  });

  it('formats integers and compact numbers', () => {
    expect(formatNumber(12450)).toBe('12,450');
    expect(formatCompactNumber(950)).toBe('950');
    expect(formatCompactNumber(15400)).toBe('15.4k');
    expect(formatCompactNumber(2_350_000)).toBe('2.4M');
  });

  it('computes quota utilization percentages and handles zero quota', () => {
    expect(computeQuotaPercent(5000, 10000)).toBe(50);
    expect(computeQuotaPercent(11250, 10000)).toBe(112.5);
    expect(computeQuotaPercent(0, 10000)).toBe(0);
    expect(computeQuotaPercent(100, 0)).toBe(100);
    expect(computeQuotaPercent(0, 0)).toBe(0);
  });

  it('classifies quota health into healthy, warning, and overage tiers', () => {
    expect(getQuotaHealth(42)).toBe('healthy');
    expect(getQuotaHealth(74.9)).toBe('healthy');
    expect(getQuotaHealth(75)).toBe('warning');
    expect(getQuotaHealth(99.9)).toBe('warning');
    expect(getQuotaHealth(100)).toBe('overage');
    expect(getQuotaHealth(140)).toBe('overage');
  });

  it('clamps progress bar width between 0 and 100', () => {
    expect(clampBarPercent(-10)).toBe(0);
    expect(clampBarPercent(64.5)).toBe(64.5);
    expect(clampBarPercent(135)).toBe(100);
  });
});
