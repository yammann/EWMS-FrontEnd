import { Injector, Signal, afterNextRender, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AbstractControl, FormArray } from '@angular/forms';

const ROWS_PER_PAGE = 50;

/**
 * أسطر نموذج طويل (بنود العقد، جدول الكميات، شبكة الحصر) معروضة على صفحات: قد تبلغ الآلاف، ورسمها كلها يجمّد الصفحة.
 * الحفظ يأخذ المصفوفة كاملة، وأول سطر خاطئ تُفتح صفحته. تُنشأ كحقل في المكوّن.
 */
export class PagedRows<G extends AbstractControl> {
  readonly pageSize = ROWS_PER_PAGE;
  readonly page = signal(1);
  /** FormArray ليس إشارة: يزيد مع كل تغيير فيه */
  private changes = signal(0);
  private injector = inject(Injector);

  readonly all: Signal<readonly G[]> = computed(() => {
    this.changes();
    return [...this.array.controls] as G[];
  });
  readonly count = computed(() => this.all().length);
  /** بحث في الأسطر (شبكة بنودها معروفة): يعرض ما يطابقه وحده، والحفظ يبقى للمصفوفة كلها */
  readonly match = signal<((group: G) => boolean) | null>(null);
  private shown = computed(() => {
    const match = this.match();
    const all = this.all().map((group, index) => ({ group, index }));
    return match ? all.filter(({ group }) => match(group)) : all;
  });
  readonly shownCount = computed(() => this.shown().length);
  readonly rows = computed(() => {
    const start = (this.page() - 1) * ROWS_PER_PAGE;
    return this.shown().slice(start, start + ROWS_PER_PAGE);
  });

  constructor(readonly array: FormArray<G>) {
    array.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.changes.update((n) => n + 1));
  }

  filter(match: ((group: G) => boolean) | null) {
    this.match.set(match);
    this.page.set(1);
  }

  /** أسطر محمّلة من الخادم: لا تجعل النموذج معدَّلاً */
  replace(groups: readonly G[]) {
    this.array.clear({ emitEvent: false });
    for (const g of groups) this.array.push(g, { emitEvent: false });
    this.array.updateValueAndValidity();
    this.page.set(1);
  }

  /** يضيف في الآخر ويفتح صفحته */
  append(...groups: G[]) {
    for (const g of groups) this.array.push(g, { emitEvent: false });
    this.array.markAsDirty();
    this.array.updateValueAndValidity();
    this.page.set(this.lastPage());
  }

  remove(index: number) {
    this.array.removeAt(index);
    this.array.markAsDirty();
    this.page.update((p) => Math.min(p, this.lastPage()));
  }

  /** يفتح صفحة أول سطر خاطئ ثم ينفّذ `reveal` بعد رسمها؛ يعيد رقم السطر، أو 0 إن سلمت كلها */
  openInvalid(reveal: () => void): number {
    const bad = this.array.controls.findIndex((g) => g.invalid);
    if (bad < 0) return 0;
    this.match.set(null);
    this.page.set(Math.floor(bad / ROWS_PER_PAGE) + 1);
    afterNextRender(reveal, { injector: this.injector });
    return bad + 1;
  }

  private lastPage() {
    return Math.max(1, Math.ceil(this.array.length / ROWS_PER_PAGE));
  }
}
