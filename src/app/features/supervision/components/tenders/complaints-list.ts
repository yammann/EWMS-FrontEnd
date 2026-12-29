import { DatePipe } from '@angular/common';
import { Component, computed, inject, input, output, signal } from '@angular/core';
import { Alert } from '@shared/ui/alert';
import { EmptyState } from '@shared/ui/empty-state';
import { Pager } from '@shared/ui/pager';
import { SearchSelect, SelectOption } from '@shared/ui/search-select';
import { SupervisionLookupsService } from '../../data-access/supervision-lookups.service';
import { SupervisionComplaintsService } from '../../data-access/supervision-tenders.service';
import {
  SupervisionComplaint,
  SupervisionTender,
  TenderStatus,
} from '../../data-access/supervision.models';
import { orgBranches } from '../../utils/org-branches';
import { PagedList } from '../../utils/paged-list';
import { SupervisionChip } from '../common/supervision-chip';
import { ComplaintDecisionDialog } from './complaint-decision-dialog';
import { ComplaintDialog } from './complaint-dialog';
import { ComplaintFormDialog } from './complaint-form-dialog';

/** تظلمات العارضين: كلها في صفحة التعاقد، أو تظلمات عملية واحدة ومعها زر التسجيل. النقر على سطر يفتح نصه وقراره. */
@Component({
  selector: 'app-complaints-list',
  imports: [
    DatePipe,
    Alert,
    EmptyState,
    Pager,
    SearchSelect,
    SelectOption,
    SupervisionChip,
    ComplaintDecisionDialog,
    ComplaintDialog,
    ComplaintFormDialog,
  ],
  templateUrl: './complaints-list.html',
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/list-tools.scss',
    '../../styles/supervision.scss',
  ],
  styles: [
    `
    :host { display: grid; gap: 20px; }
    .excerpt { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; }
  `,
  ],
})
export class ComplaintsList {
  private service = inject(SupervisionComplaintsService);

  /** تظلمات عملية واحدة؛ null = كل العمليات */
  tender = input<SupervisionTender | null>(null);
  /** تغيّر تظلم: خطوة العملية التالية تتبع ما ينتظر البت */
  changed = output<void>();

  decisions = inject(SupervisionLookupsService).enum('complaintDecision');
  branches = orgBranches();
  delaysPrices = computed(() => this.tender()?.status === TenderStatus.ObjectionPeriod);

  search = signal('');
  decision = signal(0);
  branchId = signal(0);
  private filter = computed(() => ({
    search: this.search().trim() || null,
    decision: this.decision() || null,
    branchId: this.branchId() || null,
  }));
  hasFilter = computed(() => Object.values(this.filter()).some((v) => v !== null));
  list = new PagedList<SupervisionComplaint>({
    filter: () => ({ ...this.filter(), tenderId: this.tender()?.id ?? null }),
    fetch: (q) => this.service.list(q),
    keys: () => {
      const id = this.tender()?.id;
      return id ? [`SupervisionTender:${id}`] : [];
    },
  });

  adding = signal(false);
  opened = signal<SupervisionComplaint | null>(null);
  editing = signal(false);
  /** القرار الجاري على التظلم المفتوح، من ComplaintDecision */
  deciding = signal<number | null>(null);

  /** حُفظ شيء: تبقى تفاصيل التظلم مفتوحة بحاله الجديدة، وتُغلق بعد الإضافة والحذف */
  done(complaint: SupervisionComplaint | null = null) {
    this.adding.set(false);
    this.editing.set(false);
    this.deciding.set(null);
    this.opened.set(complaint);
    this.list.load();
    this.changed.emit();
  }

  clear() {
    this.search.set('');
    this.decision.set(0);
    this.branchId.set(0);
  }
}
