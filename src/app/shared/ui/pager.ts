import { Component, computed, input, output } from '@angular/core';
import { SearchSelect, SelectOption } from './search-select';

/**
 * تقسيم صفحات موحّد للمشروع كله: «عرض 1–10 من 56»، السابق/التالي وأرقام الصفحات (مع ... عند الكثرة)، واختيار حجم الصفحة.
 * يختفي حين يكفي عدد العناصر صفحة واحدة بأصغر حجم متاح. الصفحة تبدأ من 1.
 * للقوائم المحمّلة كاملة استعمل Pagination (core/utils/pagination.ts)، وللمقسَّمة من الخادم اربط الصفحة والحجم والعدد الكلي مباشرة.
 *
 * @example <app-pager [page]="p.page()" [pageSize]="p.size()" [total]="p.total()" (pageChange)="p.go($event)" (sizeChange)="p.setSize($event)" />
 */
@Component({
  selector: 'app-pager',
  imports: [SearchSelect, SelectOption],
  template: `
    @if (visible()) {
      <nav class="pager" aria-label="تقسيم الصفحات">
        <span class="range" aria-live="polite">عرض <strong>{{ from() }}–{{ to() }}</strong> من <strong>{{ total() }}</strong></span>
        @if (pages() > 1) {
          <div class="pages">
            <button type="button" class="nav" (click)="go(page() - 1)" [disabled]="page() <= 1 || disabled()" aria-label="الصفحة السابقة">‹ السابق</button>
            @for (p of numbers(); track $index) {
              @if (p === 0) { <span class="gap" aria-hidden="true">…</span> }
              @else { <button type="button" class="num" [class.on]="p === page()" [attr.aria-current]="p === page() ? 'page' : null" (click)="go(p)" [disabled]="disabled()" [attr.aria-label]="'الصفحة ' + p">{{ p }}</button> }
            }
            <button type="button" class="nav" (click)="go(page() + 1)" [disabled]="page() >= pages() || disabled()" aria-label="الصفحة التالية">التالي ›</button>
          </div>
        }
        @if (sizes().length > 1) {
          <label class="size"><span>في الصفحة</span>
            <app-select #t1 [value]="pageSize()" (change)="sizeChange.emit(+t1.value)" aria-label="عدد العناصر في الصفحة">
              @for (s of sizes(); track s) { <option [value]="s">{{ s }}</option> }
            </app-select></label>
        }
      </nav>
    }`,
  styleUrl: './pager.scss',
})
export class Pager {
  /** رقم الصفحة الحالية (من 1) */
  page = input.required<number>();
  pageSize = input.required<number>();
  total = input.required<number>();
  /** أحجام الصفحة المتاحة للاختيار (فارغة أو بحجم واحد = بلا اختيار) */
  sizes = input<number[]>([10, 25, 50]);
  /** يعطّل الأزرار أثناء التحميل */
  disabled = input(false);

  pageChange = output<number>();
  sizeChange = output<number>();

  pages = computed(() => Math.max(1, Math.ceil(this.total() / Math.max(1, this.pageSize()))));
  from = computed(() => (this.total() === 0 ? 0 : (this.page() - 1) * this.pageSize() + 1));
  to = computed(() => Math.min(this.total(), this.page() * this.pageSize()));
  /** يظهر إن زاد العدد عن أصغر حجم صفحة متاح (وإلا فصفحة واحدة تكفي) */
  visible = computed(
    () =>
      this.total() >
      Math.min(this.pageSize(), ...(this.sizes().length ? this.sizes() : [this.pageSize()])),
  );

  /** أرقام الصفحات المعروضة؛ 0 = «…» (الأولى، الأخيرة، وما حول الحالية) */
  numbers = computed(() => {
    const total = this.pages(),
      current = this.page();
    if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
    const set = new Set(
      [1, total, current, current - 1, current + 1].filter((p) => p >= 1 && p <= total),
    );
    const sorted = [...set].sort((a, b) => a - b);
    const out: number[] = [];
    sorted.forEach((p, i) => {
      if (i && p - sorted[i - 1] > 1) out.push(0);
      out.push(p);
    });
    return out;
  });

  go(page: number) {
    const target = Math.min(Math.max(1, page), this.pages());
    if (target !== this.page()) this.pageChange.emit(target);
  }
}
