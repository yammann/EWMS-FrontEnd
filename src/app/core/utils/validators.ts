import { AbstractControl, ValidationErrors } from '@angular/forms';

/**
 * عدد صحيح: حقل الرقم يقبل كتابة 2.5 رغم step="1" فيُرفض الخادم القيمة برسالة تقنية،
 * فيُمنع هنا قبل الإرسال. الفارغ يمرّ (يُلزمه required إن لزم).
 */
export function integer(control: AbstractControl): ValidationErrors | null {
  const v = control.value;
  return v == null || v === '' || Number.isInteger(Number(v)) ? null : { integer: true };
}

/**
 * رقم كتاب أو طلب يُكتب يدوياً (رقم الديوان المركزي، الصادر، الرد المركزي): أحرف وأرقام، مع المسافة والشرطة والخط المائل،
 * وحرف أو رقم واحد على الأقل. الفارغ صالح (الإلزام قاعدة منفصلة). مطابق لـ StudyRules.IsLettersAndDigits في الخادم.
 */
export const lettersAndDigits = (c: AbstractControl<string | null>): ValidationErrors | null => {
  const value = (c.value ?? '').trim();
  return !value || (/^[\p{L}\p{Nd} /-]+$/u.test(value) && /[\p{L}\p{Nd}]/u.test(value))
    ? null
    : { lettersAndDigits: true };
};
export const LETTERS_AND_DIGITS_HINT = 'أحرف وأرقام فقط، ويُسمح بالمسافة والشرطة - والخط المائل /';
