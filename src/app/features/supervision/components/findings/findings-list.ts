import { DatePipe } from '@angular/common';
import { Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { sinceDays } from '../../utils/counts';
import { Alert } from '@shared/ui/alert';
import { EmptyState } from '@shared/ui/empty-state';
import { Pager } from '@shared/ui/pager';
import { SearchSelect, SelectOption } from '@shared/ui/search-select';
import { SupervisionLookupsService } from '../../data-access/supervision-lookups.service';
import { SupervisionVisitsService } from '../../data-access/supervision-visits.service';
import {
  FindingStatus,
  SupervisionContract,
  SupervisionFinding,
  SupervisionProject,
} from '../../data-access/supervision.models';
import { orgBranches } from '../../utils/org-branches';
import { PagedList } from '../../utils/paged-list';
import { SupervisionChip } from '../common/supervision-chip';

/**
 * الملاحظات الميدانية: المفتوحة الأقرب موعداً أولاً، ثم المغلقة. للقراءة: تُفتح وتُتابَع من نتائج الزيارات وحدها.
 * تبدأ بالمفتوحة، فهي ما ينتظر عملاً.
 */
@Component({
  selector: 'app-findings-list',
  imports: [
    DatePipe,
    RouterLink,
    Alert,
    EmptyState,
    Pager,
    SearchSelect,
    SelectOption,
    SupervisionChip,
  ],
  templateUrl: './findings-list.html',
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/list-tools.scss',
    '../../styles/supervision.scss',
  ],
  styles: [`:host { display: grid; gap: 20px; }`],
})
export class FindingsList {
  private service = inject(SupervisionVisitsService);
  private lookups = inject(SupervisionLookupsService);

  /** ملاحظات مشروع أو عقد واحد؛ بلا أي منهما = كل الملاحظات */
  project = input<SupervisionProject | null>(null);
  contract = input<SupervisionContract | null>(null);
  heading = input('');

  statuses = this.lookups.enum('findingStatus');
  priorities = this.lookups.enum('findingPriority');
  branches = orgBranches();
  sinceDays = sinceDays;
  scoped = computed(() => !!(this.project() || this.contract()));

  search = signal('');
  status = signal<number>(FindingStatus.Open);
  priority = signal(0);
  branchId = signal(0);
  overdue = signal(false);
  list = new PagedList<SupervisionFinding>({
    filter: () => ({
      search: this.search().trim() || null,
      status: this.status() || null,
      priority: this.priority() || null,
      branchId: this.branchId() || null,
      overdue: this.overdue() || null,
      projectId: this.project()?.id ?? null,
      contractId: this.contract()?.id ?? null,
    }),
    fetch: (q) => this.service.findings(q),
    keys: () => {
      const id = this.project()?.id ?? this.contract()?.projectId;
      return id ? [`SupervisionProject:${id}`] : [];
    },
  });
  /** غير العرض الافتراضي (المفتوحة) */
  narrowed = computed(
    () =>
      !!(this.search().trim() || this.priority() || this.branchId() || this.overdue()) ||
      this.status() !== FindingStatus.Open,
  );

  clear() {
    this.search.set('');
    this.status.set(FindingStatus.Open);
    this.priority.set(0);
    this.branchId.set(0);
    this.overdue.set(false);
  }
}
