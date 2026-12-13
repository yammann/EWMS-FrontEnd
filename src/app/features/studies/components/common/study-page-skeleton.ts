import { Component } from '@angular/core';

/**
 * هيكل تحميل صفحات خطوات الدراسة: يحجز مكان سطر الحالة ولوحة البيانات تحت السلسلة،
 * فيتبدّل المحتوى داخل أقسام ثابتة بدل أن تفرغ الصفحة ثم تمتلئ.
 */
@Component({
  selector: 'app-study-page-skeleton',
  template: `
    <div class="note" aria-hidden="true"></div>
    <section class="panel" aria-hidden="true">
      @for (row of rows; track row) { <div class="skeleton-row"><span></span><span></span><span></span></div> }
    </section>
    <span class="sr-only" role="status">جارٍ التحميل…</span>
  `,
  styles: [
    `
    :host { display: grid; gap: 22px; }
    .note { height: 72px; border-radius: var(--radius-lg); background: var(--fill); }
    .panel { min-height: 420px; padding: 24px; }
    .skeleton-row { grid-template-columns: repeat(3, minmax(0, 1fr)); }
    /* نص التحميل لقارئ الشاشة فقط */
    .sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  `,
  ],
})
export class StudyPageSkeleton {
  readonly rows = [1, 2, 3, 4, 5, 6];
}
