import { Directive, OnDestroy, inject } from '@angular/core';
import { FormGroupDirective } from '@angular/forms';
import { registerPageForm } from './open-page-forms';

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
  private unregister = registerPageForm(this);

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
    this.unregister();
  }
}
