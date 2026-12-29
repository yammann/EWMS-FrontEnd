import { Pipe, PipeTransform } from '@angular/core';
import { Currency } from '../data-access/supervision.models';

const SYMBOLS: Record<number, string> = { [Currency.Usd]: '$', [Currency.Syp]: 'ل.س' };

/** مبلغ بعملة العقد أو الجدول: 1,250.50 $ — وبلا عملة رقم مجرد (أسعار فروق المواد) */
export function amount(value: number | null | undefined, currency?: number | null): string {
  if (value == null) return '—';
  const text = value.toLocaleString('en-US', { maximumFractionDigits: 2 });
  const symbol = currency == null ? '' : SYMBOLS[currency];
  return symbol ? `${text} ${symbol}` : text;
}

/** اسم المشروع في قوائم الاختيار، وكوده معزول: وإلا انقلب ترتيب أجزائه وسط العربية */
export function projectLabel(p: { code: string; name: string }): string {
  return `\u2066${p.code}\u2069 — ${p.name}`;
}

/** كمية بثلاث منازل على الأكثر (دقة كميات الإشراف) */
export function quantity(value: number | null | undefined): string {
  return value == null ? '—' : value.toLocaleString('en-US', { maximumFractionDigits: 3 });
}

/** نسبة مئوية: ‎12.5% */
export function percent(value: number | null | undefined, digits = 2): string {
  return value == null
    ? '—'
    : `${value.toLocaleString('en-US', { maximumFractionDigits: digits })}%`;
}

@Pipe({ name: 'amount' })
export class AmountPipe implements PipeTransform {
  transform = amount;
}
@Pipe({ name: 'quantity' })
export class QuantityPipe implements PipeTransform {
  transform = quantity;
}
@Pipe({ name: 'percent' })
export class PercentPipe implements PipeTransform {
  transform = percent;
}
