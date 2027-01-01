import { decimal, percentage, t } from '../../core/shared/i18n';

export function money(value: number): string {
  if (value === Infinity) return '∞';
  const sign = value < 0 ? '−' : '';
  const abs = Math.abs(value);
  // Each language has its own order: $1M, but 1 M$.
  if (abs >= 1_000_000) {
    const amount = decimal(abs / 1_000_000, abs % 1_000_000 === 0 ? 0 : 2);
    return sign + t('${amount}M', { amount });
  }
  if (abs >= 100_000) return sign + t('${amount}k', { amount: Math.round(abs / 1000) });
  return sign + t('${amount}', { amount: decimal(Math.floor(abs)) });
}

/** Availability the way operators write it: more digits as it nears 100%. */
export function percent(value: number): string {
  if (value >= 1) return percentage(1);
  return percentage(Math.floor(value * 10_000) / 10_000, value >= 0.99 ? 2 : 1);
}
