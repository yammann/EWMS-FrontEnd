import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NotificationService } from '@core/services/notification.service';
import { liveReload } from '@core/services/live-reload';
import { money } from '@core/utils/format';
import { ActionButton } from '@shared/ui/action-button';
import { Alert } from '@shared/ui/alert';
import { EmptyState } from '@shared/ui/empty-state';
import { PageHeader } from '@shared/ui/page-header';
import { latestRequest } from '@shared/ui/track-request';
import { StudyCostBars } from '../../components/dashboard/study-cost-bars';
import { StudyGauge } from '../../components/dashboard/study-gauge';
import { StudyPie } from '../../components/dashboard/study-pie';
import { StudyStackedColumns } from '../../components/dashboard/study-stacked-columns';
import { StudyDashboardService } from '../../data-access/study-dashboard.service';
import { STUDY_GAUGE_ORDER, STUDY_STAGES, StudyDashboard } from '../../data-access/studies.models';

/**
 * لوحة مؤشرات الدراسات لرئيس فرع الدراسات (ViewStudyDashboard)، مطابقة للوحة المعتمدة (Power BI):
 * سبعة مؤشرات نصف دائرية، ثم توزع الكشوف التقديرية، وحالة التكاليف (أعمدة مكدسة)، والمشاريع المسلّمة (دائري).
 * الأرقام يحسبها الباكاند لدراسات فرع المستخدم.
 */
@Component({
  selector: 'app-study-dashboard-page',
  imports: [
    PageHeader,
    ActionButton,
    Alert,
    EmptyState,
    StudyGauge,
    StudyStackedColumns,
    StudyPie,
    StudyCostBars,
  ],
  styleUrls: ['../../../../shared/styles/dashboard-layout.scss', './study-dashboard-page.scss'],
  templateUrl: './study-dashboard-page.html',
})
export class StudyDashboardPage {
  private latest = latestRequest();
  private service = inject(StudyDashboardService);

  data = signal<StudyDashboard | null>(null);
  loading = signal(false);
  error = signal('');
  money = money;

  /** المؤشرات بترتيب اللوحة المعتمدة (من اليمين)، والإجمالي آخرها */
  gauges = computed(() => {
    const d = this.data();
    if (!d) return [];
    const stages = STUDY_GAUGE_ORDER.map((key) => STUDY_STAGES.find((s) => s.key === key)!);
    return [
      ...stages.map((s) => ({
        key: s.key as string,
        label: s.gaugeLabel,
        value: d.counts[s.key],
        color: s.gaugeColor,
      })),
      { key: 'total', label: 'عدد المشاريع الإجمالي', value: d.total, color: 'var(--accent)' },
    ];
  });

  /** الأعمدة من الأكبر إلى الأصغر كما في اللوحة المعتمدة */
  columns = computed(() =>
    [...(this.data()?.byStudyBranch ?? [])].sort((a, b) => b.total - a.total),
  );
  delivered = computed(() =>
    (this.data()?.byStudyBranch ?? []).map((b) => ({
      key: b.studyBranchId,
      name: b.name,
      code: b.code,
      value: b.counts.delivered,
    })),
  );
  costs = computed(() =>
    (this.data()?.byStudyBranch ?? []).map((b) => ({
      key: b.studyBranchId,
      name: b.name,
      value: b.estimatedCostSyp,
    })),
  );
  unconverted = computed(() =>
    (this.data()?.byStudyBranch ?? []).reduce((sum, b) => sum + b.unconvertedCostCount, 0),
  );

  constructor() {
    // أي حفظ في الدراسات أو الهيكل (أسماء الفروع) من أي مستخدم، أو دفعة إشعارات، يعيد التحميل بصمت
    liveReload(['studies', 'org'], () => this.load());
    inject(NotificationService)
      .changes$.pipe(takeUntilDestroyed())
      .subscribe(() => this.load());
    this.load();
  }

  load() {
    this.latest(this.service.get(), this.loading, this.error, (d) => this.data.set(d));
  }
}
