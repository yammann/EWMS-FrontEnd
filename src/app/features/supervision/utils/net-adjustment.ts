import { Pipe, PipeTransform } from '@angular/core';
import { amount } from './supervision-format';

/** تعديل مالي كما في ورقة المطابقة: «حسم 1,250 $» أو «إضافة 300 $»؛ السالب يُحسم من المقاول */
@Pipe({ name: 'net' })
export class NetPipe implements PipeTransform {
  transform(value: number, currency?: number | null) {
    if (!value) return 'لا فرق';
    return `${value < 0 ? 'حسم' : 'إضافة'} ${amount(Math.abs(value), currency)}`;
  }
}
