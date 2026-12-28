import { ElementRef } from '@angular/core';
import { FormGroup } from '@angular/forms';

/**
 * قبل الحفظ: يعيد true إن كان النموذج صالحاً، وإلا يُظهر أخطاء الحقول وينقل التركيز إلى أول حقل فيه خطأ
 * (في النماذج الطويلة قد يكون خارج الشاشة).
 */
export function formReady(form: FormGroup, host: ElementRef<HTMLElement>): boolean {
  form.markAllAsTouched();
  if (form.valid) return true;
  const field = host.nativeElement.querySelector<HTMLElement>('[formControlName].ng-invalid');
  const target = field?.matches('input, textarea')
    ? field
    : field?.querySelector<HTMLElement>('input, button');
  target?.focus();
  target?.scrollIntoView?.({ block: 'center' });
  return false;
}
