import { Directive, OnDestroy, inject } from '@angular/core';
import { FormGroupDirective } from '@angular/forms';

/** نماذج الصفحات المفتوحة الآن (صفحة كاملة لا نافذة) */
const openForms = new Set<PageForm>();

/** هل في الصفحة نموذج كامل عُدِّل ولم يُحفظ؟ (الحارس يسأل قبل المغادرة) */
export const hasUnsavedPageForm = () => [...openForms].some((form) => form.isDirty());

/**
 * نموذج طويل في صفحة كاملة (العقد، نتائج الزيارة، شبكة الكميات): يُسأل المستخدم قبل ضياع ما كتبه، كما في النوافذ.
 * `<form appPageForm [formGroup]="form">`. بعد الحفظ وقبل الانتقال: `form.markAsPristine()`.
 */
@Directive({
  selector: 'form[appPageForm]',
  host: { '(window:beforeunload)': 'onBeforeUnload($event)' },
})
export class PageForm implements OnDestroy {
  private group = inject(FormGroupDirective);

  constructor() {
    openForms.add(this);
  }

  isDirty() {
    return this.group.form.dirty;
  }

  /** إغلاق التبويب أو تحديثه والنموذج معدَّل: المتصفح يسأل */
  protected onBeforeUnload(event: BeforeUnloadEvent) {
    if (!this.isDirty()) return;
    event.preventDefault();
    event.returnValue = '';
  }

  ngOnDestroy() {
    openForms.delete(this);
  }
}
