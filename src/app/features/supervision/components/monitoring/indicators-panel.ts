import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { orEmpty } from '@core/http/or-empty';
import { liveReload } from '@core/services/live-reload';
import { daysAr } from '@core/utils/arabic-count';
import { Alert } from '@shared/ui/alert';
import { DateInput } from '@shared/ui/date-input';
import { EmptyState } from '@shared/ui/empty-state';
import { Icon } from '@shared/ui/icon';
import { SearchSelect, SelectOption } from '@shared/ui/search-select';
import { latestRequest } from '@shared/ui/track-request';
import { SupervisionAccess } from '../../data-access/supervision-access';
import { SupervisionLookupsService } from '../../data-access/supervision-lookups.service';
import { SupervisionMonitoringService } from '../../data-access/supervision-monitoring.service';
import { SupervisionIndicators } from '../../data-access/supervision.models';
import { indicatorChange, indicatorValue } from '../../utils/indicator-format';
import { orgBranches } from '../../utils/org-branches';
import { Period, daysRemaining, periods } from '../../utils/periods';
import { contractorFilter, projectFilter } from '../../utils/pick-filter';
import { UrlFilters } from '../../utils/url-filters';
import { IndicatorBars } from './indicator-bars';

/** مؤشرات فترة مقارنةً بالتي قبلها: سطر لكل مؤشر، والنقر عليه يفتح توزّعه. الأقسام والأسماء من الخادم كما تأتي */
@Component({
  selector: 'app-indicators-panel',
  imports: [
    DatePipe,
    RouterLink,
    Alert,
    DateInput,
    EmptyState,
    Icon,
    SearchSelect,
    SelectOption,
    IndicatorBars,
  ],
  templateUrl: './indicators-panel.html',
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/list-tools.scss',
    '../../styles/supervision.scss',
    './indicators-panel.scss',
  ],
})
export class IndicatorsPanel {
  private service = inject(SupervisionMonitoringService);
  private latest = latestRequest();

  can = inject(SupervisionAccess).can;
  paths = inject(SupervisionLookupsService).enum('tenderPath');
  branches = orgBranches();
  project = projectFilter();
  contractor = contractorFilter();
  parties = signal<string[]>([]);
  readonly periods = periods();
  daysAr = daysAr;

  /** فارغان = الشهر الحالي */
  from = signal('');
  to = signal('');
  path = signal(0);
  party = signal('');
  branchId = signal(0);
  private url = new UrlFilters({
    from: this.from,
    to: this.to,
    project: this.project.id,
    path: this.path,
    contractor: this.contractor.id,
    party: this.party,
    branch: this.branchId,
  });

  /** الخادم يريد اليومين معاً أو لا شيء */
  range = computed(() => {
    const sent = this.from() && this.to();
    const { from, to } = this.periods[0];
    return sent ? { from: this.from(), to: this.to() } : { from, to };
  });
  period = computed(() => {
    const { from, to } = this.range();
    return this.periods.find((p) => p.from === from && p.to === to)?.id ?? '';
  });
  remaining = computed(() => daysRemaining(this.range().to));

  private filter = computed(() => ({
    ...this.range(),
    projectId: this.project.id() || null,
    path: this.path() || null,
    contractorId: this.contractor.id() || null,
    requestingParty: this.party() || null,
    branchId: this.branchId() || null,
  }));
  hasFilter = computed(
    () =>
      !!(
        this.project.id() ||
        this.path() ||
        this.contractor.id() ||
        this.party() ||
        this.branchId()
      ) || this.period() !== this.periods[0].id,
  );
  exportQuery = computed(() => ({
    ...this.range(),
    branch: this.branchId() || null,
    project: this.project.id() || null,
    path: this.path() || null,
    party: this.party() || null,
    contractor: this.contractor.id() || null,
  }));

  data = signal<SupervisionIndicators | null>(null);
  loading = signal(false);
  error = signal('');
  /** المؤشرات المفتوح توزّعها: تبقى مفتوحة عند تغيير الفترة */
  opened = signal<ReadonlySet<string>>(new Set());

  sections = computed(() =>
    (this.data()?.sections ?? [])
      .filter((s) => s.indicators.length)
      .map((s) => ({
        ...s,
        rows: s.indicators.map((i) => ({
          indicator: i,
          /** المفتاح نفسه يتكرر لكل عملة */
          id: `${s.key}-${i.key}-${i.currency ?? 0}`,
          value: indicatorValue(i, i.value),
          previous: i.isSnapshot ? null : indicatorValue(i, i.previous),
          change: indicatorChange(i),
        })),
      })),
  );

  constructor() {
    effect(() => {
      this.filter();
      untracked(() => this.load());
    });
    effect(() => {
      const branch = this.branchId();
      this.service
        .requestingParties(branch || null)
        .pipe(orEmpty(() => undefined))
        .subscribe((list) => this.parties.set(list));
    });
    liveReload('supervision', () => this.load());
  }

  load() {
    this.latest(this.service.indicators(this.filter()), this.loading, this.error, (d) =>
      this.data.set(d),
    );
  }

  pick(period: Period) {
    const current = period === this.periods[0];
    this.setRange(current ? '' : period.from, current ? '' : period.to);
  }
  setFrom(from: string) {
    if (from) this.setRange(from, this.range().to);
  }
  setTo(to: string) {
    if (to) this.setRange(this.range().from, to);
  }
  private setRange(from: string, to: string) {
    this.from.set(from);
    this.to.set(to);
  }

  toggle(id: string) {
    this.opened.update((open) => {
      const next = new Set(open);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }

  clear() {
    this.url.clear();
  }
}
