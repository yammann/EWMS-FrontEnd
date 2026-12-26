/**
 * أقل تاريخ يقبله التطبيق في أي حقل تاريخ (قرار المستخدم 2026-12-19): لا يُختار ولا يُحفظ تاريخ قبله.
 * يطبّقه <app-date-input> (shared/ui/date-input.ts) على كل حقول التاريخ.
 */
export const APP_MIN_DATE = '2024-12-08';

/** أقل تاريخ بصيغة العرض الموحّدة yyyy/MM/dd — لرسائل المستخدم */
export const APP_MIN_DATE_LABEL = APP_MIN_DATE.replaceAll('-', '/');

/**
 * هل القيمة (yyyy-MM-dd أو yyyy-MM-ddTHH:mm) تاريخ أقدم من أقل تاريخ في التطبيق؟ الفارغ ليس أقدم.
 * المقارنة نصية على جزء التاريخ: صيغة ISO تُرتَّب أبجدياً كترتيبها الزمني.
 */
export function isBeforeAppMinDate(value: unknown): boolean {
  return typeof value === 'string' && value !== '' && value.slice(0, 10) < APP_MIN_DATE;
}
