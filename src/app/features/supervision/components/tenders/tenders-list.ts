import { DatePipe } from '@angular/common';
import { Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Alert } from '@shared/ui/alert';
import { EmptyState } from '@shared/ui/empty-state';
import { Pager } from '@shared/ui/pager';
import { SearchSelect, SelectOption } from '@shared/ui/search-select';
import { SupervisionLookupsService } from '../../data-access/supervision-lookups.service';
import { SupervisionTendersService } from '../../data-access/supervision-tenders.service';
import { SupervisionTender } from '../../data-access/supervision.models';
import { orgBranches } from '../../utils/org-branches';
import { PagedList } from '../../utils/paged-list';
import { AmountPipe } from '../../utils/supervision-format';
import { UrlFilters } from '../../utils/url-filters';
import { SupervisionChip } from '../common/supervision-chip';

/** عمليات التعاقد: في صفحتها بكل الفلاتر، وفي صفحة المشروع بعملياته وحدها */
@Component({
  selector: 'app-tenders-list',
  imports: [
    DatePipe,
    RouterLink,
    Alert,
    EmptyState,
    Pager,
    SearchSelect,
    SelectOption,
    AmountPipe,
    SupervisionChip,
  ],
  templateUrl: './tenders-list.html',
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/list-tools.scss',
    '../../styles/supervision.scss',
  ],
  styles: [`:host { display: grid; gap: 20px; }`],
})
export class TendersList {
  private service = inject(SupervisionTendersService);
  private lookups = inject(SupervisionLookupsService);

  /** عمليات مشروع واحد؛ بلا مشروع = صفحة التعاقد */
  projectId = input<number | null>(null);
  heading = input('');
  /** زر «طلب تعاقد» في عمليات المشروع (canAddTender) */
  canAdd = input(false);

  statuses = this.lookups.enum('tenderStatus');
  paths = this.lookups.enum('tenderPath');
  branches = orgBranches();

  search = signal('');
  status = signal(0);
  path = signal(0);
  branchId = signal(0);
  active = signal(false);
  private url = new UrlFilters(
    {
      q: this.search,
      status: this.status,
      path: this.path,
      branch: this.branchId,
      active: this.active,
    },
    () => !this.projectId(),
  );
  private filter = computed(() => ({
    search: this.search().trim() || null,
    status: this.status() || null,
    path: this.path() || null,
    branchId: this.branchId() || null,
    active: this.active() || null,
  }));
  hasFilter = computed(() => Object.values(this.filter()).some((v) => v !== null));
  list = new PagedList<SupervisionTender>({
    filter: () => ({ ...this.filter(), projectId: this.projectId() }),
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
