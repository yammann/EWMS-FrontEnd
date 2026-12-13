import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';
import { optional } from './form-rows';

/**
 * مدير المشروع من خارج النظام (2026-12-12، طلب المستخدم): خيار في قائمة المدير نفسها بدل موظف، ومعه اسم يُكتب.
 * يبدأ في الرد (المدير المقترح) فيُقترح في أمر البدء، ومنه ينتقل إلى المشروع. لا حساب له: لا رؤية كاملة بصفته مديراً
 * ولا إشعارات ولا يظهر في «مشاريعي»؛ معرّف المستخدم عندها null والاسم في externalManagerName (أو proposedExternalManagerName).
 */
export const OUTSIDE_MANAGER = -1;
export const OUTSIDE_MANAGER_OPTION = 'من خارج النظام…';
export const OUTSIDE_MANAGER_TAG = 'من خارج النظام';
export const OUTSIDE_MANAGER_HINT =
  'لا حساب له في النظام: لا تصله الإشعارات ولا يرى المشروع بصفته مديراً.';

/** قيمتا النموذج من المحفوظ: موظف، أو «من خارج النظام» مع اسمه، أو لا شيء (0) */
export function managerChoice(
  userId: number | null | undefined,
  outsideName: string | null | undefined,
): { userId: number; name: string } {
  if (userId) return { userId, name: '' };
  const name = outsideName?.trim();
  return name ? { userId: OUTSIDE_MANAGER, name } : { userId: 0, name: '' };
}

/** قيمتا الإرسال: الموظف وحده أو الاسم وحده، لا الاثنان */
export function managerPayload(
  userId: number,
  name: string,
): { userId: number | null; outsideName: string | null } {
  return userId === OUTSIDE_MANAGER
    ? { userId: null, outsideName: optional(name) }
    : { userId: userId > 0 ? userId : null, outsideName: null };
}

/** تحقق على مستوى النموذج: «من خارج النظام» يحتاج اسماً */
export function outsideManagerNeedsName(selectKey: string, nameKey: string): ValidatorFn {
  return (g: AbstractControl): ValidationErrors | null =>
    g.get(selectKey)?.value === OUTSIDE_MANAGER && !String(g.get(nameKey)?.value ?? '').trim()
      ? { outsideName: true }
      : null;
}

/** اسم العرض: الموظف، أو «الاسم (من خارج النظام)»، أو فارغ */
export function managerLabel(
  name: string | null | undefined,
  userId: number | null | undefined,
  outsideName: string | null | undefined,
): string {
  const outside = outsideName?.trim();
  if (!userId && outside) return `${outside} (${OUTSIDE_MANAGER_TAG})`;
  return name?.trim() ?? '';
}

/** اسم الطباعة: الاسم وحده، موظفاً كان أو من خارج النظام */
export function managerPrintName(
  name: string | null | undefined,
  outsideName: string | null | undefined,
): string {
  return name?.trim() || outsideName?.trim() || '';
}
