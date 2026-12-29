import { DatePipe } from '@angular/common';
import { Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Alert } from '@shared/ui/alert';
import { DateInput } from '@shared/ui/date-input';
import { EmptyState } from '@shared/ui/empty-state';
import { Pager } from '@shared/ui/pager';
import { SearchSelect, SelectOption } from '@shared/ui/search-select';
import { SupervisionAccess } from '../../data-access/supervision-access';
import { SupervisionContractsService } from '../../data-access/supervision-contracts.service';
import { SupervisionLookupsService } from '../../data-access/supervision-lookups.service';
import { SupervisionContract } from '../../data-access/supervision.models';
import { orgBranches } from '../../utils/org-branches';
import { PagedList } from '../../utils/paged-list';
import { AmountPipe } from '../../utils/supervision-format';
import { UrlFilters } from '../../utils/url-filters';
import { ProgressAxis } from '../common/progress-axis';
import { SupervisionChip } from '../common/supervision-chip';

/** العقود بشريطي مدتها وإنجازها: في صفحتها بكل الفلاتر، وفي صفحة المشروع والمقاول بعقودهما وحدها */
@Component({
  selector: 'app-contracts-list',
  imports: [
    DatePipe,
    RouterLink,
    Alert,
    DateInput,
    EmptyState,
    Pager,
    SearchSelect,
    SelectOption,
    AmountPipe,
    ProgressAxis,
    SupervisionChip,
  ],
  templateUrl: './contracts-list.html',
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/list-tools.scss',
    '../../styles/supervision.scss',
  ],
  styles: [`:host { display: grid; gap: 20px; }`],
})
export class ContractsList {
  private service = inject(SupervisionContractsService);

  /** عقود مشروع أو مقاول واحد؛ بلا أي منهما = صفحة العقود */
  projectId = input<number | null>(null);
  contractorId = input<number | null>(null);
  heading = input('');
  /** زر «عقد جديد» في عقود المشروع (canAddContract) */
  canAdd = input(false);

  can = inject(SupervisionAccess).can;
  statuses = inject(SupervisionLookupsService).enum('contractStatus');
  branches = orgBranches();
  scoped = computed(() => !!(this.projectId() || this.contractorId()));

  search = signal('');
  status = signal(0);
  branchId = signal(0);
  delayed = signal(false);
  from = signal('');
  to = signal('');
  private url = new UrlFilters(
    {
      q: this.search,
      status: this.status,
      branch: this.branchId,
      delayed: this.delayed,
      from: this.from,
      to: this.to,
    },
    () => !this.scoped(),
  );
  private filter = computed(() => ({
    search: this.search().trim() || null,
    status: this.status() || null,
    branchId: this.branchId() || null,
    delayed: this.delayed() || null,
    from: this.from() || null,
    to: this.to() || null,
  }));
  hasFilter = computed(() => Object.values(this.filter()).some((v) => v !== null));
  list = new PagedList<SupervisionContract>({
    filter: () => ({
      ...this.filter(),
      projectId: this.projectId(),
      contractorId: this.contractorId(),
    }),
    fetch: (q) => this.service.list(q),
    keys: () => {
      const project = this.projectId();
      return project ? [`SupervisionProject:${project}`] : [];
    },
  });

  clear() {
    this.url.clear();
  }
}
