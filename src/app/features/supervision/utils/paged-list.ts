import { effect, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, Subject, debounceTime } from 'rxjs';
import { PagedResult } from '@core/models/paged-result.model';
import { LiveTopic, liveReload } from '@core/services/live-reload';
import { latestRequest } from '@shared/ui/track-request';

const PAGE_SIZE = 20;

export interface PagedListOptions<T> {
  /** فلاتر القائمة من إشارات الصفحة: أي تغيّر فيها يعيد القائمة إلى صفحتها الأولى */
  filter: () => object;
  fetch: (query: object) => Observable<PagedResult<T>>;
  /** مفاتيح السجل الذي تخصه القائمة (قائمة داخل صفحة عقد أو مشروع)؛ بلا مفاتيح = كل تغيير في الإشراف */
  keys?: () => readonly string[];
  /** مجالات التحديث اللحظي؛ الإشراف وحده افتراضياً */
  topics?: readonly LiveTopic[];
}

/**
 * قائمة مرقّمة من الخادم بفلاترها: حالة واحدة لكل قوائم الإشراف (المشاريع، العقود، الكفالات، الزيارات…).
 * تُنشأ كحقل في المكوّن: `list = new PagedList({ filter: () => ({ search: this.search() }), fetch: (q) => service.list(q) })`.
 * أول تحميل فوري، وما بعده بمهلة قصيرة تجمع الكتابة في البحث، وتُعاد القائمة بصمت عند أي حفظ في الإشراف.
 */
export class PagedList<T> {
  readonly rows = signal<T[]>([]);
  readonly total = signal(0);
  readonly page = signal(1);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly pageSize = PAGE_SIZE;
  private latest = latestRequest();

  constructor(private options: PagedListOptions<T>) {
    const changes = new Subject<void>();
    changes.pipe(debounceTime(300), takeUntilDestroyed()).subscribe(() => this.goTo(1));
    let current: string | null = null;
    effect(() => {
      const next = JSON.stringify(options.filter());
      if (next === current) return;
      const first = current === null;
      current = next;
      untracked(() => (first ? this.load() : changes.next()));
    });
    liveReload(options.topics ?? 'supervision', () => this.load(), { keys: options.keys });
  }

  goTo(page: number) {
    this.page.set(page);
    this.load();
  }

  load() {
    const query = {
      ...untracked(this.options.filter),
      page: this.page(),
      pageSize: PAGE_SIZE,
    };
    this.latest(this.options.fetch(query), this.loading, this.error, (r) => {
      // حُذف آخر سطر في الصفحة الأخيرة: تعود إلى ما قبلها بدل صفحة فارغة
      if (!r.items.length && r.totalCount && this.page() > 1) {
        this.goTo(this.page() - 1);
        return;
      }
      this.rows.set(r.items);
      this.total.set(r.totalCount);
    });
  }
}
