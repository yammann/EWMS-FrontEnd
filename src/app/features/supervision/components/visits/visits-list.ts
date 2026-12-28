import { DatePipe } from '@angular/common';
import { Component, computed, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Alert } from '@shared/ui/alert';
import { DateInput } from '@shared/ui/date-input';
import { EmptyState } from '@shared/ui/empty-state';
import { Pager } from '@shared/ui/pager';
import { SearchSelect, SelectOption } from '@shared/ui/search-select';
import { SupervisionAccess } from '../../data-access/supervision-access';
import { SupervisionLookupsService } from '../../data-access/supervision-lookups.service';
import { SupervisionVisitsService } from '../../data-access/supervision-visits.service';
import {
  SupervisionContract,
  SupervisionProject,
  SupervisionVisit,
  VisitState,
} from '../../data-access/supervision.models';
import { takesDocuments } from '../../utils/document-kinds';
import { orgBranches } from '../../utils/org-branches';
import { PagedList } from '../../utils/paged-list';
import { SupervisionChip } from '../common/supervision-chip';
import { VisitFormDialog } from './visit-form-dialog';

type Quick = 'all' | 'mine' | 'results' | 'archive';

/**
 * الزيارات الأحدث موعداً أولاً: في صفحتها بكل الفلاتر، وفي صفحة المشروع والعقد بزياراتهما وحدها.
 * من يُدخل نتائج زياراته وحدها لا يعيد له الخادم غيرها.
 */
@Component({
  selector: 'app-visits-list',
  imports: [
    DatePipe,
    RouterLink,
    Alert,
    DateInput,
    EmptyState,
    Pager,
    SearchSelect,
    SelectOption,
    SupervisionChip,
    VisitFormDialog,
  ],
  templateUrl: './visits-list.html',
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/list-tools.scss',
    '../../styles/supervision.scss',
  ],
  styles: [
    `:host { display: grid; gap: 20px; } .segmented { flex-wrap: wrap; justify-self: start; max-width: 100%; }`,
  ],
})
export class VisitsList {
  private service = inject(SupervisionVisitsService);
  private lookups = inject(SupervisionLookupsService);
  private router = inject(Router);

  /** زيارات مشروع أو عقد واحد؛ بلا أي منهما = صفحة الزيارات */
  project = input<SupervisionProject | null>(null);
  contract = input<SupervisionContract | null>(null);
  heading = input('');

  can = inject(SupervisionAccess).can;
  types = this.lookups.enum('visitType');
  states = this.lookups.enum('visitState');
  branches = orgBranches();
  scoped = computed(() => !!(this.project() || this.contract()));
  adding = signal(false);
  canAdd = computed(() => {
    const contract = this.contract();
    return !!contract && this.can().createVisit && takesDocuments(contract);
  });

  /** «زياراتي» لمن يرى زيارات غيره */
  quicks = computed<{ id: Quick; label: string }[]>(() => [
    { id: 'all', label: 'الكل' },
    ...(this.can().viewAllVisits ? [{ id: 'mine', label: 'زياراتي' } as const] : []),
    { id: 'results', label: 'تنتظر النتائج' },
    { id: 'archive', label: 'تنتظر الأرشفة' },
  ]);
  quick = signal<Quick>('all');
  search = signal('');
  type = signal(0);
  state = signal(0);
  branchId = signal(0);
  from = signal('');
  to = signal('');
  /** الأقسام السريعة تحدد الحالة بنفسها */
  picksState = computed(() => this.quick() === 'all' || this.quick() === 'mine');
  private filter = computed(() => ({
    search: this.search().trim() || null,
    visitType: this.type() || null,
    state: this.picksState()
      ? this.state() || null
      : this.quick() === 'results'
        ? VisitState.AwaitingResults
        : VisitState.AwaitingArchive,
    mine: this.quick() === 'mine' || null,
    branchId: this.branchId() || null,
    from: this.from() || null,
    to: this.to() || null,
  }));
  hasFilter = computed(() => Object.values(this.filter()).some((v) => v !== null));
  list = new PagedList<SupervisionVisit>({
    filter: () => ({
      ...this.filter(),
      projectId: this.project()?.id ?? null,
      contractId: this.contract()?.id ?? null,
    }),
    fetch: (q) => this.service.list(q),
    keys: () => {
      const id = this.project()?.id ?? this.contract()?.projectId;
      return id ? [`SupervisionProject:${id}`] : [];
    },
  });

  staff = (visit: SupervisionVisit) => visit.document.people.map((p) => p.name).join('، ');

  clear() {
    this.quick.set('all');
    this.search.set('');
    this.type.set(0);
    this.state.set(0);
    this.branchId.set(0);
    this.from.set('');
    this.to.set('');
  }

  added(visit: SupervisionVisit) {
    this.adding.set(false);
    this.router.navigate(['/supervision/visits', visit.document.id]);
  }
}
