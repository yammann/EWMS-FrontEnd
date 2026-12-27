import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { Subject, debounceTime } from 'rxjs';
import { AppPermission } from '@core/constants/access';
import { AuthService } from '@core/services/auth.service';
import { Alert } from '@shared/ui/alert';
import { EmptyState } from '@shared/ui/empty-state';
import { PageHeader } from '@shared/ui/page-header';
import { Pager } from '@shared/ui/pager';
import { latestRequest } from '@shared/ui/track-request';
import { StudyProjectCard } from '../../components/project/project-card';
import { StudyProjectsService } from '../../data-access/study-projects.service';
import { StudyProject, StudyQualityPhase } from '../../data-access/studies.models';
import { liveReload } from '@core/services/live-reload';

const PAGE_SIZE = 20;
type View = 'waiting' | 'done';
const VIEWS: { key: View; label: string; phase: StudyQualityPhase; empty: string }[] = [
  {
    key: 'waiting',
    label: 'بانتظار الطباعة',
    phase: StudyQualityPhase.ScheduleUploaded,
    empty: 'لا مشاريع تنتظر الطباعة والأرشفة الآن.',
  },
  {
    key: 'done',
    label: 'طُبعت وأُرشفت',
    phase: StudyQualityPhase.Archived,
    empty: 'لم تُطبع مخططات أي مشروع بعد.',
  },
];

/**
 * قائمة عمل مكتب الطباعة والأرشفة: المشاريع التي أُكّد الجدول الزمني لتنفيذها (الخطوة 4) فتنتظر طباعة مخططاتها، وما طُبع
 * وأُرشف (الخطوة 5: بانتظار تأكيد التسليم، أو سُلِّم، أو اكتمل إصدار بعد إعادة فتحه). كل بطاقة تفتح صفحة الطباعة والأرشفة للمشروع.
 * القائمة من StudyProjects/GetAll فتحتاج عرض المشاريع أيضاً (يمنحها الخادم لدور المكتب)، وإلا تظهر رسالته.
 */
@Component({
  selector: 'app-study-archive-queue-page',
  imports: [PageHeader, Alert, EmptyState, Pager, StudyProjectCard],
  template: `
    <div class="page">
      <app-page-header eyebrow="فرع الدراسات" heading="الطباعة والأرشفة"
                       subtitle="مشاريع أُكّد الجدول الزمني لتنفيذها: تُطبع مخططاتها وتُؤرشف، ثم يُرسل تسليم المشروع للتوقيع">
        <button class="btn btn-ghost" type="button" (click)="load()" [disabled]="loading()">تحديث</button>
      </app-page-header>

      <div class="filters">
        <div class="filters-row">
          <nav class="segmented" role="tablist" aria-label="حالة الطباعة">
            @for (v of views; track v.key) {
              <button type="button" role="tab" [class.on]="view() === v.key" [attr.aria-selected]="view() === v.key" (click)="setView(v.key)">{{ v.label }}</button>
            }
          </nav>
          <input autocomplete="off" #q class="search" type="search" dir="auto" placeholder="بحث بالكود أو اسم المشروع…" aria-label="بحث"
                 [value]="search()" (input)="search.set(q.value); changed()">
        </div>
      </div>

      <app-alert [message]="error()" retryLabel="إعادة المحاولة" (retry)="load()" />

      @if (loading() && !rows().length) {
        <section class="panel"><app-empty-state>جارٍ التحميل…</app-empty-state></section>
      } @else if (!rows().length && !error()) {
        <section class="panel"><div class="empty-state"><h3>{{ search().trim() ? 'لا نتائج مطابقة' : current().empty }}</h3>
          <p>يُشعَر المكتب كلما أُكّد الجدول الزمني لتنفيذ مشروع في فرعه.</p></div></section>
      } @else if (rows().length) {
        <div class="cards" [class.dim]="loading()">
          @for (p of rows(); track p.id) { <app-study-project-card [project]="p" [showBranch]="orgWide()" [link]="['/studies/projects', p.id, 'archive']" /> }
        </div>
        <app-pager [sizes]="[]" [page]="page()" [pageSize]="pageSize" [total]="total()" [disabled]="loading()" (pageChange)="goTo($event)" />
      }
    </div>
  `,
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/list-tools.scss',
  ],
  styles: [
    `
    .cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 290px), 1fr)); gap: 14px; }
    .dim { opacity: .55; transition: opacity .15s; }
  `,
  ],
})
export class StudyArchiveQueuePage {
  private service = inject(StudyProjectsService);
  private router = inject(Router);
  private auth = inject(AuthService);
  private latest = latestRequest();

  readonly views = VIEWS;
  pageSize = PAGE_SIZE;
  /** اسم الفرع على البطاقة لمن يتصفح المؤسسة */
  orgWide = computed(() => this.auth.hasPermission(AppPermission.ViewOrganizationDashboard));

  view = signal<View>('waiting');
  current = computed(() => VIEWS.find((v) => v.key === this.view())!);
  search = signal('');
  rows = signal<StudyProject[]>([]);
  total = signal(0);
  page = signal(1);
  loading = signal(false);
  error = signal('');

  private search$ = new Subject<void>();

  constructor() {
    // التحديث اللحظي: أي حفظ من أي مستخدم في هذه المجالات يعيد تحميل الصفحة
    liveReload('studies', () => this.load());
    this.search$.pipe(debounceTime(300), takeUntilDestroyed()).subscribe(() => {
      this.page.set(1);
      this.load();
    });
    // ?view=done من رابط مباشر؛ تبديل التبويب يحدّث الرابط فيُعاد التحميل من هنا
    inject(ActivatedRoute)
      .queryParamMap.pipe(takeUntilDestroyed())
      .subscribe((p) => {
        this.view.set(p.get('view') === 'done' ? 'done' : 'waiting');
        this.page.set(1);
        this.load();
      });
  }

  setView(view: View) {
    this.router.navigate([], {
      queryParams: { view: view === 'waiting' ? null : view },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }
  changed() {
    this.search$.next();
  }
  goTo(page: number) {
    this.page.set(page);
    this.load();
  }

  load() {
    const filter = {
      qualityPhase: this.current().phase,
      search: this.search().trim() || null,
      page: this.page(),
      pageSize: PAGE_SIZE,
    };
    this.latest(this.service.list(filter), this.loading, this.error, (r) => {
      this.rows.set(r.items);
      this.total.set(r.totalCount);
    });
  }
}
