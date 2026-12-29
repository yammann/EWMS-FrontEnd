/**
 * تواريخ النظام (الإنشاء/التعديل/السجل) تُحفظ UTC وتصل بلا منطقة زمنية — نضيف Z ليعرضها المتصفح بالتوقيت المحلي.
 * (تاريخا البدء والإنجاز يسجّلهما الخادم بتوقيته المحلي ويُعرضان كما هما.)
 */
export function utcDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  return new Date(/[zZ]|[+-]\d\d:\d\d$/.test(value) ? value : value + 'Z');
}

/** مبلغ بالليرة السورية بلا كسور زائدة: 12,500 ل.س */
export function money(value: number | null | undefined): string {
  return value == null ? '—' : `${value.toLocaleString('en-US', { maximumFractionDigits: 2 })} ل.س`;
}

/** كمية بخانتين عشريتين على الأكثر */
export function qty(value: number): string {
  return value.toLocaleString('en-US', { maximumFractionDigits: 2 });
}

/** تاريخ اليوم (أو التاريخ المعطى) المحلي بصيغة yyyy-MM-dd — قيمة حقل date */
export function localDateInput(d: Date = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** الوقت المحلي بصيغة <input type="datetime-local">: 2027-01-15T09:30 */
export function localDateTimeInput(d: Date = new Date()): string {
  return `${localDateInput(d)}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** يوم كامل بالميلي ثانية */
export const DAY_MS = 86_400_000;

/** أسماء الأشهر الميلادية بالتسمية المستعملة في سوريا (كانون الثاني … كانون الأول)، بترتيب Date.getMonth */
export const AR_MONTHS: readonly string[] = [
  'كانون الثاني',
  'شباط',
  'آذار',
  'نيسان',
  'أيار',
  'حزيران',
  'تموز',
  'آب',
  'أيلول',
  'تشرين الأول',
  'تشرين الثاني',
  'كانون الأول',
];

/** أسماء أيام الأسبوع المختصرة بدءاً من الأحد، بترتيب Date.getDay */
export const AR_WEEKDAYS: readonly string[] = [
  'أحد',
  'اثنين',
  'ثلاثاء',
  'أربعاء',
  'خميس',
  'جمعة',
  'سبت',
];

/** تاريخ من الخادم (yyyy-MM-dd…) بصيغة yyyy/MM/dd كما وصل، بلا تحويل منطقة زمنية؛ القيمة الفارغة تصير `empty` */
export function dayText(value: string | null | undefined, empty = '—'): string {
  return value ? value.slice(0, 10).replaceAll('-', '/') : empty;
}
