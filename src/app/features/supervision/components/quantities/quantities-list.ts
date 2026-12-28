import { DatePipe } from '@angular/common';
import { Component, computed, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Alert } from '@shared/ui/alert';
import { EmptyState } from '@shared/ui/empty-state';
import { Pager } from '@shared/ui/pager';
import { SearchSelect, SelectOption } from '@shared/ui/search-select';
import { SupervisionAccess } from '../../data-access/supervision-access';
import { SupervisionLookupsService } from '../../data-access/supervision-lookups.service';
import { SupervisionReportsService } from '../../data-access/supervision-reports.service';
import {
  SupervisionContract,
  SupervisionQuantityReport,
} from '../../data-access/supervision.models';
import { documentLink, takesDocuments } from '../../utils/document-kinds';
import { orgBranches } from '../../utils/org-branches';
import { PagedList } from '../../utils/paged-list';
import { PercentPipe } from '../../utils/supervision-format';
import { SupervisionChip } from '../common/supervision-chip';
import { QuantityFormDialog } from './quantity-form-dialog';

/** محاضر حصر الكميات: كلها في صفحة الوثائق، أو محاضر عقد في صفحته */
@Component({
  selector: 'app-quantities-list',
  imports: [
    DatePipe,
    RouterLink,
    Alert,
    EmptyState,
    Pager,
    SearchSelect,
    SelectOption,
    PercentPipe,
    QuantityFormDialog,
    SupervisionChip,
  ],
  templateUrl: './quantities-list.html',
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/list-tools.scss',
    '../../styles/supervision.scss',
  ],
  styles: [`:host { display: grid; gap: 20px; }`],
})
export class QuantitiesList {
  private service = inject(SupervisionReportsService);
  private lookups = inject(SupervisionLookupsService);
  private router = inject(Router);

  contract = input<SupervisionContract | null>(null);
  heading = input('');

  can = inject(SupervisionAccess).can;
  statuses = this.lookups.enum('documentStatus');
  branches = orgBranches();
  link = documentLink;
  adding = signal(false);
  canAdd = computed(() => {
    const contract = this.contract();
    return !!contract && this.can().createQuantities && takesDocuments(contract);
  });

  search = signal('');
  status = signal(0);
  branchId = signal(0);
  private filter = computed(() => ({
    search: this.search().trim() || null,
    status: this.status() || null,
    branchId: this.branchId() || null,
  }));
  hasFilter = computed(() => Object.values(this.filter()).some((v) => v !== null));
  list = new PagedList<SupervisionQuantityReport>({
    filter: () => ({ ...this.filter(), contractId: this.contract()?.id ?? null }),
    fetch: (q) => this.service.quantities(q),
    keys: () => {
      const contract = this.contract();
      return contract ? [`SupervisionContract:${contract.id}`] : [];
    },
  });

  clear() {
    this.search.set('');
    this.status.set(0);
    this.branchId.set(0);
  }

  /** الخطوة التالية إدخال كمياته: في صفحة المحضر */
  added(report: SupervisionQuantityReport) {
    this.adding.set(false);
    this.router.navigate(documentLink(report.document));
  }
}
