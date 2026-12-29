import { WritableSignal, effect, inject, untracked } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';

type UrlFilter = WritableSignal<string> | WritableSignal<number> | WritableSignal<boolean>;

/**
 * فلاتر قائمة في رابط صفحتها: تبدأ منه (رابط من المتابعة، تحديث الصفحة، رجوع من سجل)، ويتبعها كلما غيّرها المستخدم.
 * المفتاح اسم المعامل، والقيمة عند الإنشاء هي الفارغة فلا تُكتب: نص، أو رقم (0 = الكل)، أو نعم/لا.
 * تُنشأ كحقل قبل `PagedList`، فيكون أول تحميل بفلاتر الرابط. و`enabled` لقائمة تظهر أيضاً داخل صفحة سجل: لا رابط لها هناك.
 */
export class UrlFilters {
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private entries: { key: string; filter: WritableSignal<unknown>; empty: unknown }[];

  constructor(filters: Record<string, UrlFilter>, enabled: () => boolean = () => true) {
    this.entries = Object.entries(filters).map(([key, f]) => {
      const filter = f as WritableSignal<unknown>;
      return { key, filter, empty: untracked(filter) };
    });
    let read = false;
    effect(() => {
      const values = this.entries.map((e) => [e.key, this.text(e.filter(), e.empty)] as const);
      if (!enabled()) return;
      untracked(() => {
        if (read) this.write(values);
        else this.read();
        read = true;
      });
    });
  }

  clear() {
    for (const { filter, empty } of this.entries) filter.set(empty);
  }

  private read() {
    const params = this.route.snapshot.queryParamMap;
    for (const { key, filter, empty } of this.entries) {
      const value = params.get(key);
      if (value === null) continue;
      if (typeof empty === 'number') filter.set(Number(value) || empty);
      else filter.set(typeof empty === 'boolean' ? value === '1' : value);
    }
  }

  private write(values: (readonly [string, string | null])[]) {
    const params = this.route.snapshot.queryParamMap;
    if (values.every(([key, value]) => params.get(key) === value)) return;
    this.router.navigate([], {
      queryParams: Object.fromEntries(values),
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  private text(value: unknown, empty: unknown): string | null {
    if (value === empty) return null;
    return typeof value === 'boolean' ? (value ? '1' : '0') : String(value);
  }
}
