import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { formatPhone } from '@core/utils/phone';
import { Alert } from '@shared/ui/alert';
import { EmptyState } from '@shared/ui/empty-state';
import { PageHeader } from '@shared/ui/page-header';
import { Pager } from '@shared/ui/pager';
import { SearchSelect, SelectOption } from '@shared/ui/search-select';
import { SupervisionChip } from '../../components/common/supervision-chip';
import { ContractorFormDialog } from '../../components/contractors/contractor-form-dialog';
import { SupervisionAccess } from '../../data-access/supervision-access';
import { SupervisionContractorsService } from '../../data-access/supervision-contractors.service';
import { SupervisionLookupsService } from '../../data-access/supervision-lookups.service';
import { ContractorStatus, SupervisionContractor } from '../../data-access/supervision.models';
import { PagedList } from '../../utils/paged-list';

/** سجل المقاولين والاستشاريين والمزوّدين: واحد لكل الأفرع، فلا فلتر فرع */
@Component({
  selector: 'app-contractors-page',
  imports: [
    DatePipe,
    RouterLink,
    Alert,
    EmptyState,
    PageHeader,
    Pager,
    SearchSelect,
    SelectOption,
    SupervisionChip,
    ContractorFormDialog,
  ],
  templateUrl: './contractors-page.html',
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/list-tools.scss',
    '../../styles/supervision.scss',
  ],
})
export class ContractorsPage {
  private service = inject(SupervisionContractorsService);
  private router = inject(Router);
  private lookups = inject(SupervisionLookupsService);

  can = inject(SupervisionAccess).can;
  kinds = this.lookups.enum('contractorKind');
  statuses = this.lookups.enum('contractorStatus');
  statusOf = ContractorStatus;
  formatPhone = formatPhone;

  search = signal('');
  kind = signal(0);
  status = signal(0);
  hasFilter = computed(() => !!(this.search().trim() || this.kind() || this.status()));
  list = new PagedList<SupervisionContractor>({
    filter: () => ({
      search: this.search().trim() || null,
      kind: this.kind() || null,
      status: this.status() || null,
    }),
    fetch: (q) => this.service.list(q),
  });
  adding = signal(false);

  clear() {
    this.search.set('');
    this.kind.set(0);
    this.status.set(0);
  }

  added(contractor: SupervisionContractor) {
    this.adding.set(false);
    this.router.navigate(['/supervision/contractors', contractor.id]);
  }
}
