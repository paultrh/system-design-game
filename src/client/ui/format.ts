import { decimal, percentage, t } from '../../core/shared/i18n';

export function money(value: number): string {
  if (value === Infinity) return '∞';
  const sign = value < 0 ? '−' : '';
  const abs = Math.abs(value);
  const amount =
    abs >= 1_000_000
      ? `${decimal(abs / 1_000_000, abs % 1_000_000 === 0 ? 0 : 2)}M`
      : abs >= 100_000
        ? `${Math.round(abs / 1000)}k`
        : decimal(Math.floor(abs));
  return sign + t('${amount}', { amount });
}

/** Availability the way operators write it: more digits as it nears 100%. */
export function percent(value: number): string {
  if (value >= 1) return percentage(1);
  return percentage(Math.floor(value * 10_000) / 10_000, value >= 0.99 ? 2 : 1);
}
