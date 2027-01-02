import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { liveReload } from '@core/services/live-reload';
import { daysAr } from '@core/utils/arabic-count';
import { Alert } from '@shared/ui/alert';
import { EmptyState } from '@shared/ui/empty-state';
import { SearchSelect, SelectOption } from '@shared/ui/search-select';
import { StatTile } from '@shared/ui/stat-tile';
import { latestRequest } from '@shared/ui/track-request';
import { SupervisionAccess } from '../../data-access/supervision-access';
import { SupervisionMonitoringService } from '../../data-access/supervision-monitoring.service';
import {
  GuaranteeStatus,
  SupervisionContractingDashboard,
  SupervisionDeadline,
  SupervisionGuaranteeSummary,
  SupervisionOwner,
} from '../../data-access/supervision.models';
import { inDays, sinceDays } from '../../utils/counts';
import { orgBranches } from '../../utils/org-branches';
import { documentRecordLink, recordLink } from '../../utils/record-links';
import { AmountPipe } from '../../utils/supervision-format';
import { UrlFilters } from '../../utils/url-filters';
import { RecordAnchor } from '../common/record-anchor';
import { WaitingTable } from './waiting-table';

const DEFAULT_DAYS = 30;

/** «فات اليوم»: نهاية التقديم بساعتها، فالحكم من isOverdue لا من عدد الأيام */
const dueText = (d: SupervisionDeadline) =>
  d.isOverdue ? `فات ${sinceDays(Math.max(0, -d.daysLeft))}` : inDays(Math.max(0, d.daysLeft));

/** أعداد التأمينات الأربعة ومبالغها بعملة سطرها */
const amounts = (g: SupervisionGuaranteeSummary) => [
  { key: 'held', count: g.heldCount, amount: g.heldAmount, tone: '' },
  { key: 'expiring', count: g.expiringCount, amount: g.expiringAmount, tone: 'soon' },
  { key: 'expired', count: g.expiredCount, amount: g.expiredAmount, tone: 'late' },
  { key: 'releasable', count: g.releasableCount, amount: g.releasableAmount, tone: 'soon' },
];

/** لوحة قسم التعاقد كما هي الآن: أين تقف العمليات والعقود، وما تأخر وعند من، والمواعيد، والتأمينات المحجوزة */
@Component({
  selector: 'app-contracting-dashboard',
  imports: [
    DatePipe,
    NgTemplateOutlet,
    RouterLink,
    Alert,
    EmptyState,
    SearchSelect,
    SelectOption,
    StatTile,
    AmountPipe,
    RecordAnchor,
    WaitingTable,
  ],
  templateUrl: './contracting-dashboard.html',
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/list-tools.scss',
    '../../styles/supervision.scss',
    './contracting-dashboard.scss',
  ],
})
export class ContractingDashboard {
  private service = inject(SupervisionMonitoringService);
  private latest = latestRequest();

  can = inject(SupervisionAccess).can;
  branches = orgBranches();
  readonly horizons = [7, 15, DEFAULT_DAYS, 60, 90, 180];
  daysAr = daysAr;

  branchId = signal(0);
  days = signal(DEFAULT_DAYS);
  private url = new UrlFilters({ branch: this.branchId, days: this.days });

  data = signal<SupervisionContractingDashboard | null>(null);
  loading = signal(false);
  error = signal('');

  /** الفرع المختار ينتقل مع كل رابط من اللوحة إلى قائمتها */
  private branch = computed(() => (this.branchId() ? { branch: this.branchId() } : {}));
  exportQuery = this.branch;
  /** ما لم يتّسع له الجدول من المتأخرة، وإلا فكل ما ينتظر */
  waitingQuery = computed(() => {
    const d = this.data();
    const more = !!d && d.lateTotal > d.stalled.length;
    return { tab: 'waiting', ...(more ? { late: 1 } : {}), ...this.branch() };
  });

  stages = computed(() => {
    const d = this.data();
    if (!d) return [];
    const { viewTenders, viewContracts } = this.can();
    return [
      {
        title: 'عمليات التعاقد',
        total: d.tendersTotal,
        path: viewTenders ? '/supervision/tenders' : null,
        items: d.tenders,
      },
      {
        title: 'العقود قبل المباشرة',
        total: d.contractsTotal,
        path: viewContracts ? '/supervision/contracts' : null,
        items: d.contracts,
      },
    ].map((group) => ({
      ...group,
      items: group.items.map((s) => ({
        ...s,
        link: s.count ? group.path : null,
        query: { status: s.status, ...this.branch() },
      })),
    }));
  });

  deadlines = computed(() => {
    const can = this.can();
    return (this.data()?.deadlines ?? []).map((d) => ({
      ...d,
      key: `${d.kind}:${d.entityType}:${d.entityId}`,
      due: dueText(d),
      // عنوان الكفالة من الخادم يتضمن رقمها ومقاولها، فيكفي وحده
      ...(d.entityType === SupervisionOwner.Guarantee
        ? { name: d.title, subtitle: '' }
        : { name: d.number || 'بلا رقم', subtitle: d.title }),
      link:
        d.entityType === SupervisionOwner.Document
          ? // قرارا لجنتي الفض، وهما من «الوثائق»
            documentRecordLink(can, { id: d.entityId, kind: 0 })
          : recordLink(can, d.entityType, d.entityId),
    }));
  });

  guarantees = computed(() =>
    (this.data()?.guarantees ?? []).map((g) => ({
      ...g,
      key: `${g.kind}:${g.currency}`,
      query: {
        tab: 'guarantees',
        status: GuaranteeStatus.Held,
        kind: g.kind,
        ...this.branch(),
      },
      // كل رقم يفتح قائمته بالعدد نفسه، بعملة سطره
      amounts: amounts(g).map((a) => ({
        ...a,
        query: {
          tab: 'guarantees',
          status: GuaranteeStatus.Held,
          kind: g.kind,
          currency: g.currency,
          ...(a.key === 'held' ? {} : { state: a.key }),
          ...(a.key === 'expiring' ? { days: this.data()!.horizonDays } : {}),
          ...this.branch(),
        },
      })),
    })),
  );

  constructor() {
    effect(() => {
      this.branchId();
      this.days();
      untracked(() => this.load());
    });
    liveReload('supervision', () => this.load());
  }

  load() {
    this.latest(
      this.service.contracting({ branchId: this.branchId() || null, days: this.days() }),
      this.loading,
      this.error,
      (d) => this.data.set(d),
    );
  }
}
