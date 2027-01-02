import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { formatPhone } from '@core/utils/phone';
import { countAr } from '@core/utils/arabic-count';
import { ActionIcon } from '@shared/ui/action-icon';
import { Alert } from '@shared/ui/alert';
import { ConfirmService } from '@shared/ui/confirm.service';
import { DeleteActionContent } from '@shared/ui/delete-action-content';
import { EmptyState } from '@shared/ui/empty-state';
import { Icon } from '@shared/ui/icon';
import { WarningsList } from '../../components/changes/warnings-list';
import { SupervisionActivity } from '../../components/common/supervision-activity';
import { SupervisionAttachments } from '../../components/common/supervision-attachments';
import { SupervisionChip } from '../../components/common/supervision-chip';
import { ContractsList } from '../../components/contracts/contracts-list';
import { ContractorFormDialog } from '../../components/contractors/contractor-form-dialog';
import { ContractorStatusDialog } from '../../components/contractors/contractor-status-dialog';
import { SupervisionAccess } from '../../data-access/supervision-access';
import { SupervisionContractorsService } from '../../data-access/supervision-contractors.service';
import {
  ContractorStatus,
  SupervisionContractor,
  SupervisionOwner,
} from '../../data-access/supervision.models';
import { contractsAr } from '../../utils/counts';
import { RecordPage } from '../../utils/record-page';
import { AmountPipe, PercentPipe } from '../../utils/supervision-format';

const cardsAr = (n: number) =>
  countAr(n, {
    zero: 'لا بطاقات',
    one: 'بطاقة واحدة',
    two: 'بطاقتين',
    few: 'بطاقات',
    many: 'بطاقة',
  });

/** سجل مقاول: بياناته ووثائقه، وأهليته للتعاقد بسببها ومدتها، ومرفقاته وسجل تغييراته */
@Component({
  selector: 'app-contractor-page',
  imports: [
    DatePipe,
    ActionIcon,
    Alert,
    DeleteActionContent,
    EmptyState,
    Icon,
    AmountPipe,
    PercentPipe,
    SupervisionActivity,
    SupervisionAttachments,
    SupervisionChip,
    ContractorFormDialog,
    ContractorStatusDialog,
    ContractsList,
    WarningsList,
  ],
  templateUrl: './contractor-page.html',
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/list-tools.scss',
    '../../styles/supervision.scss',
  ],
})
export class ContractorPage {
  private service = inject(SupervisionContractorsService);
  private router = inject(Router);
  private confirm = inject(ConfirmService);

  can = inject(SupervisionAccess).can;
  owner = SupervisionOwner.Contractor;
  statusOf = ContractorStatus;
  formatPhone = formatPhone;
  contractsAr = contractsAr;
  cardsAr = cardsAr;
  dialog = signal<'edit' | 'suspend' | 'activate' | null>(null);

  page = new RecordPage<SupervisionContractor>({
    fetch: (id) => this.service.get(id),
    keys: (id) => [`SupervisionContractor:${id}`],
  });

  saved(contractor: SupervisionContractor) {
    this.dialog.set(null);
    this.page.show(contractor);
  }

  async remove(c: SupervisionContractor) {
    const sure = await this.confirm.ask(
      `حذف «${c.name}» من سجل المقاولين؟ لا يمكن التراجع عنه.`,
      'حذف',
      'حذف من السجل',
      'delete',
    );
    if (sure)
      this.page.act(
        'delete',
        this.service.remove(c.id),
        'حُذف من السجل',
        () => this.router.navigate(['/supervision/contractors']),
        'delete',
      );
  }
}
