import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, debounceTime } from 'rxjs';
import { AppPermission } from '@core/constants/access';
import { orEmpty } from '@core/http/or-empty';
import { Branch } from '@core/models/ewms.models';
import { AuthService } from '@core/services/auth.service';
import { LookupsService } from '@core/services/lookups.service';
import { Alert } from '@shared/ui/alert';
import { EmptyState } from '@shared/ui/empty-state';
import { PageHeader } from '@shared/ui/page-header';
import { Pager } from '@shared/ui/pager';
import { latestRequest } from '@shared/ui/track-request';
import { StudyProjectCard } from '../../components/project/project-card';
import { StudyProjectsService } from '../../data-access/study-projects.service';
import { StudyLookupsService } from '../../data-access/study-lookups.service';
import {
  PROJECT_STATUSES,
  QUALITY_PHASES,
  StudyBranch,
  StudyProject,
} from '../../data-access/studies.models';
import { ActivatedRoute } from '@angular/router';
import { SearchSelect, SelectOption } from '@shared/ui/search-select';
import { liveReload } from '@core/services/live-reload';

import { DateInput } from '@shared/ui/date-input';
const PAGE_SIZE = 20;

/**
 * مشاريع الدراسات: بحث بالكود أو الاسم، وفلتر بالحالة وخطوة ضبط الجودة والفرع (لنظرة المؤسسة)، وفرع الدراسة (المركزية أو فرع جغرافي)
 * وفترة البدء المخطط (من/إلى) — 2026-12-12، والمشاريع بطاقات (قرار 2026-11-16):
 * نسبة الإنجاز، المتأخر، الأيام الباقية، وشريط مراحل العمل مع المرحلة الحالية (StudyProjectCard).
 * المشروع يُنشئه الخادم تلقائياً عند اعتماد أمر البدء (2026-12-20)؛ والإنشاء اليدوي من صفحة الأمر حين يتعذّر ذلك.
 */
@Component({
  selector: 'app-study-projects-page',
  imports: [
    DateInput,
    SearchSelect,
    SelectOption,
    PageHeader,
    Alert,
    EmptyState,
    Pager,
    StudyProjectCard,
  ],
  templateUrl: './study-projects-page.html',
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/list-tools.scss',
  ],
  styles: [
    `
    .cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 290px), 1fr)); gap: 14px; }
    .dim { opacity: .55; transition: opacity .15s; }
    .legend { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 16px; font-size: var(--text-sm); color: var(--ink-500); }
    .legend span { display: inline-flex; align-items: center; gap: 6px; }
    .k { width: 14px; height: 7px; border-radius: 3px; background: var(--fill-strong); }
    .k.s-closed { background: var(--brand-500); }
    .k.s-active { background: var(--info-500); }
    .k.s-late { background: var(--danger-500); }
  `,
  ],
})
export class StudyProjectsPage {
  private service = inject(StudyProjectsService);
  private auth = inject(AuthService);
  private latest = latestRequest();

  statuses = PROJECT_STATUSES;
  pageSize = PAGE_SIZE;
  // الحقن خارج computed: يُعاد حسابه إن تحدّثت الصلاحيات بعد الإقلاع (خارج سياق الحقن)
  orgWide = computed(() => this.auth.hasPermission(AppPermission.ViewOrganizationDashboard));

  qualityPhases = QUALITY_PHASES;

  search = signal('');
  status = signal(0);
  /** خطوة ضبط الجودة (2 = قائمة عمل قسم الجودة)؛ من الرابط ?quality= ليُفتح من إشعار أو رابط مباشر */
  qualityPhase = signal(0);
  branchId = signal(0);
  branches = signal<Branch[]>([]);
  /** فرع الدراسة: المركزية أو فرع جغرافي (الوسطى، الجنوبية…) */
  studyBranchId = signal(0);
  private studyBranches = signal<StudyBranch[]>([]);
  /** أفرع الدراسة المعروضة: لنظرة المؤسسة تُقصر على الفرع المختار إن وُجد، ويُلحق اسم الفرع بالاسم المكرّر فقط لتمييزه */
  studyBranchOptions = computed(() => {
    const branch = this.branchId();
    const list = this.studyBranches().filter((b) => !branch || b.branchId === branch);
    const repeated = (name: string) => list.filter((b) => b.name === name).length > 1;
    return list.map((b) => ({
      id: b.id,
      label: repeated(b.name) ? `${b.name} — ${b.branchName}` : b.name,
    }));
  });
  /** فترة البدء المخطط للمشروع (yyyy-MM-dd) */
  from = signal('');
  to = signal('');
  hasFilter = computed(
    () =>
      !!(
        this.search().trim() ||
        this.status() ||
        this.qualityPhase() ||
        this.branchId() ||
        this.studyBranchId() ||
        this.from() ||
        this.to()
      ),
  );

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
    if (this.orgWide())
      inject(LookupsService)
        .branchOptions()
        .pipe(orEmpty(() => undefined))
        .subscribe((b) => this.branches.set(b));
    inject(StudyLookupsService)
      .studyBranches()
      .pipe(orEmpty(() => undefined))
      .subscribe((b) => this.studyBranches.set(b));
    const quality = Number(inject(ActivatedRoute).snapshot.queryParamMap.get('quality'));
    if (QUALITY_PHASES.some((q) => q.value === quality)) this.qualityPhase.set(quality);
    this.load();
  }

  changed() {
    this.search$.next();
  }
  clear() {
    this.search.set('');
    this.status.set(0);
    this.qualityPhase.set(0);
    this.branchId.set(0);
    this.studyBranchId.set(0);
    this.from.set('');
    this.to.set('');
    this.page.set(1);
    this.load();
  }
  /** تغيير الفرع يمسح فرع الدراسة إن لم يكن من أفرعه */
  setBranch(id: number) {
    this.branchId.set(id);
    if (!this.studyBranchOptions().some((b) => b.id === this.studyBranchId()))
      this.studyBranchId.set(0);
    this.changed();
  }
  goTo(page: number) {
    this.page.set(page);
    this.load();
  }

  load() {
    const filter = {
      status: this.status() || null,
      qualityPhase: this.qualityPhase() || null,
      search: this.search().trim() || null,
      branchId: this.branchId() || null,
      studyBranchId: this.studyBranchId() || null,
      from: this.from() || null,
      to: this.to() || null,
      page: this.page(),
      pageSize: PAGE_SIZE,
    };
    this.latest(this.service.list(filter), this.loading, this.error, (r) => {
      this.rows.set(r.items);
      this.total.set(r.totalCount);
    });
  }
}
