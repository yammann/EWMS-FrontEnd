import { daysAr } from '@core/utils/arabic-count';
import { SupervisionIndicator } from '../data-access/supervision.models';
import { amount, percent, quantity } from './supervision-format';

/** قيمة مؤشر بوحدتها؛ «—» = لا بيانات يُحسب منها */
export function indicatorValue(
  i: Pick<SupervisionIndicator, 'unit' | 'currency'>,
  value: number | null,
): string {
  if (value === null) return '—';
  if (i.unit === 'amount') return amount(value, i.currency);
  if (i.unit === 'percent') return percent(value);
  // متوسط الأيام قد يأتي بكسر
  if (i.unit === 'days') return Number.isInteger(value) && value ? daysAr(value) : `${value} يوم`;
  return quantity(value);
}

export interface IndicatorChange {
  text: string;
  tone: 'good' | 'bad' | '';
}

/** التغيّر عن الفترة السابقة، ولونه مما يعدّه الخادم تحسناً؛ null = لا مقارنة (السابقة صفر أو بلا بيانات، أو رقم الآن) */
export function indicatorChange(
  i: Pick<SupervisionIndicator, 'changePercent' | 'higherIsBetter'>,
): IndicatorChange | null {
  const change = i.changePercent;
  if (change === null) return null;
  if (change === 0) return { text: 'بلا تغيّر', tone: '' };
  const up = change > 0;
  return {
    text: `${up ? 'زاد' : 'نقص'} ${percent(Math.abs(change), 1)}`,
    tone: i.higherIsBetter === null ? '' : up === i.higherIsBetter ? 'good' : 'bad',
  };
}
