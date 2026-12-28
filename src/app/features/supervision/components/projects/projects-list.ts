import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { GOVERNORATES } from '@core/constants/governorates';
import { orEmpty } from '@core/http/or-empty';
import { countAr, daysAr } from '@core/utils/arabic-count';
import { Alert } from '@shared/ui/alert';
import { DateInput } from '@shared/ui/date-input';
import { EmptyState } from '@shared/ui/empty-state';
import { Pager } from '@shared/ui/pager';
import { SearchSelect, SelectOption } from '@shared/ui/search-select';
import { SupervisionAccess } from '../../data-access/supervision-access';
import { SupervisionLookupsService } from '../../data-access/supervision-lookups.service';
import { SupervisionProjectsService } from '../../data-access/supervision-projects.service';
import {
  SupervisionExecutingBranch,
  SupervisionProject,
} from '../../data-access/supervision.models';
import { orgBranches } from '../../utils/org-branches';
import { PagedList } from '../../utils/paged-list';
import { ProgressAxis } from '../common/progress-axis';
import { SupervisionChip } from '../common/supervision-chip';

const contractsAr = (n: number) =>
  countAr(n, { zero: 'لا عقود', one: 'عقد واحد', two: 'عقدان', few: 'عقود', many: 'عقداً' });

/** مشاريع الإشراف بفلاترها: الحالة والفرع التنفيذي والمحافظة وتاريخ أمر التنفيذ، و«أتابعها» */
@Component({
  selector: 'app-supervision-projects-list',
  imports: [
    DatePipe,
    RouterLink,
    Alert,
    DateInput,
    EmptyState,
    Pager,
    SearchSelect,
    SelectOption,
    ProgressAxis,
    SupervisionChip,
  ],
  templateUrl: './projects-list.html',
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/list-tools.scss',
    '../../styles/supervision.scss',
  ],
  styles: [`:host { display: grid; gap: 20px; }`],
})
export class SupervisionProjectsList {
  private service = inject(SupervisionProjectsService);
  private lookups = inject(SupervisionLookupsService);

  can = inject(SupervisionAccess).can;
  statuses = this.lookups.enum('projectStatus');
  governorates = GOVERNORATES;
  branches = orgBranches();
  executing = signal<SupervisionExecutingBranch[]>([]);
  contractsAr = contractsAr;
  daysAr = daysAr;

  search = signal('');
  status = signal(0);
  branchId = signal(0);
  executingId = signal(0);
  governorate = signal('');
  mine = signal(false);
  from = signal('');
  to = signal('');
  private filter = computed(() => ({
    search: this.search().trim() || null,
    status: this.status() || null,
    branchId: this.branchId() || null,
    executingBranchId: this.executingId() || null,
    governorateCode: this.governorate() || null,
    mine: this.mine() || null,
    from: this.from() || null,
    to: this.to() || null,
  }));
  hasFilter = computed(() => Object.values(this.filter()).some((v) => v !== null));
  list = new PagedList<SupervisionProject>({
    filter: this.filter,
    fetch: (q) => this.service.list(q),
  });

  constructor() {
    this.lookups
      .executingBranches()
      .pipe(orEmpty(() => undefined))
      .subscribe((b) => this.executing.set(b));
  }

  clear() {
    this.search.set('');
    this.status.set(0);
    this.branchId.set(0);
    this.executingId.set(0);
    this.governorate.set('');
    this.mine.set(false);
    this.from.set('');
    this.to.set('');
  }
}
