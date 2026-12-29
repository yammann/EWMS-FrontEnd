import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { liveReload } from '@core/services/live-reload';
import { Alert } from '@shared/ui/alert';
import { EmptyState } from '@shared/ui/empty-state';
import { Pager } from '@shared/ui/pager';
import { SearchSelect, SelectOption } from '@shared/ui/search-select';
import { latestRequest } from '@shared/ui/track-request';
import { SupervisionAccess } from '../../data-access/supervision-access';
import { SupervisionMonitoringService } from '../../data-access/supervision-monitoring.service';
import { SupervisionWaiting, SupervisionWaitingStep } from '../../data-access/supervision.models';
import { orgBranches } from '../../utils/org-branches';
import { PagedList } from '../../utils/paged-list';
import { projectFilter } from '../../utils/pick-filter';
import { UrlFilters } from '../../utils/url-filters';
import { WaitingTable } from './waiting-table';

/** كل ما ينتظر خطوة من أحد، الأقدم أولاً: العمليات، والعقود قبل المباشرة، والوثائق المنتظرة توقيعاً */
@Component({
  selector: 'app-waiting-list',
  imports: [RouterLink, Alert, EmptyState, Pager, SearchSelect, SelectOption, WaitingTable],
  templateUrl: './waiting-list.html',
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/list-tools.scss',
  ],
  styles: [
    `:host { display: grid; grid-template-columns: minmax(0, 1fr); gap: 20px; } .export { margin-inline-start: auto; }`,
  ],
})
export class WaitingList {
  private service = inject(SupervisionMonitoringService);
  private latestSteps = latestRequest();

  can = inject(SupervisionAccess).can;
  branches = orgBranches();
  project = projectFilter();

  step = signal(0);
  late = signal(false);
  branchId = signal(0);
  private url = new UrlFilters({
    step: this.step,
    project: this.project.id,
    late: this.late,
    branch: this.branchId,
  });
  private filter = computed(() => ({
    step: this.step() || null,
    projectId: this.project.id() || null,
    lateOnly: this.late() || null,
    branchId: this.branchId() || null,
  }));
  hasFilter = computed(() => Object.values(this.filter()).some((v) => v !== null));
  list = new PagedList<SupervisionWaiting>({
    filter: this.filter,
    fetch: (q) => this.service.waiting(q),
  });

  /** خيارات «الخطوة» بأعدادها من اللوحة: تكفيها صلاحية المتابعة، بخلاف القوائم الثابتة */
  steps = signal<SupervisionWaitingStep[]>([]);
  private stepsLoading = signal(false);
  private stepsError = signal('');

  /** التقرير بفلاتر الصفحة نفسها؛ يعرض المتأخرة وحدها ما لم يُطلب غيرها */
  exportQuery = computed(() => ({
    branch: this.branchId() || null,
    project: this.project.id() || null,
    step: this.step() || null,
    all: this.late() ? null : 1,
  }));

  constructor() {
    effect(() => {
      this.branchId();
      untracked(() => this.loadSteps());
    });
    liveReload('supervision', () => this.loadSteps());
  }

  private loadSteps() {
    this.latestSteps(
      this.service.contracting({ branchId: this.branchId() || null }),
      this.stepsLoading,
      this.stepsError,
      (d) => this.steps.set(d.waitingSteps),
    );
  }

  clear() {
    this.url.clear();
  }
}
