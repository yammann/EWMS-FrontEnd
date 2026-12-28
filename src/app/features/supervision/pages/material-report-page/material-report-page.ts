import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Pagination } from '@core/utils/pagination';
import { ActionButton } from '@shared/ui/action-button';
import { ActionIcon } from '@shared/ui/action-icon';
import { Alert } from '@shared/ui/alert';
import { ConfirmService } from '@shared/ui/confirm.service';
import { DeleteActionContent } from '@shared/ui/delete-action-content';
import { EmptyState } from '@shared/ui/empty-state';
import { Pager } from '@shared/ui/pager';
import { ToastService } from '@shared/ui/toast.service';
import { ExcelImport } from '../../components/common/excel-import';
import { SupervisionAttachments } from '../../components/common/supervision-attachments';
import { DocumentHeader } from '../../components/documents/document-header';
import { DocumentPeople } from '../../components/documents/document-people';
import { MaterialFormDialog } from '../../components/materials/material-form-dialog';
import { SupervisionAccess } from '../../data-access/supervision-access';
import { SupervisionReportsService } from '../../data-access/supervision-reports.service';
import {
  AttachmentKind,
  DocumentKind,
  SupervisionItemsImportReport,
  SupervisionOwner,
  SupervisionMaterialLine,
  SupervisionMaterialReport,
} from '../../data-access/supervision.models';
import { RecordPage } from '../../utils/record-page';
import { AmountPipe, QuantityPipe } from '../../utils/supervision-format';

/**
 * مطابقة مواد المستودع P_05: المستودع والتقارير المرجعية، ثم كل مادة بما سُحب منها وما نُفّذ وما أُعيد، والفرق وقيمته والإجراء
 * المقترح فيه. السعر في النموذج الورقي بلا عملة، فيُعرض رقماً.
 */
@Component({
  selector: 'app-material-report-page',
  imports: [
    DatePipe,
    RouterLink,
    ActionButton,
    ActionIcon,
    Alert,
    DeleteActionContent,
    EmptyState,
    Pager,
    AmountPipe,
    QuantityPipe,
    DocumentHeader,
    DocumentPeople,
    ExcelImport,
    MaterialFormDialog,
    SupervisionAttachments,
  ],
  templateUrl: './material-report-page.html',
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/list-tools.scss',
    '../../styles/supervision.scss',
  ],
  styles: [`.description { min-width: 200px; overflow-wrap: anywhere; }`],
})
export class MaterialReportPage {
  private service = inject(SupervisionReportsService);
  private router = inject(Router);
  private confirm = inject(ConfirmService);
  private toast = inject(ToastService);

  can = inject(SupervisionAccess).can;
  owner = SupervisionOwner.Document;
  scan = AttachmentKind.SignedScan;
  editing = signal(false);
  importing = signal(false);

  page = new RecordPage<SupervisionMaterialReport>({
    fetch: (id) => this.service.material(id),
    keys: (id, report) => [
      `SupervisionDocument:${id}`,
      ...(report ? [`SupervisionContract:${report.document.contract!.id}`] : []),
    ],
  });
  /** مطابقة الاستلام PC_04_02 */
  match = computed(() => this.page.record()?.document.kind === DocumentKind.MaterialMatch);
  lines = new Pagination<SupervisionMaterialLine>(() => this.page.record()?.lines ?? [], {
    size: 25,
  });

  send = (file: File, dryRun: boolean) =>
    this.service.importMaterials(this.page.id(), file, dryRun);
  template = () => this.service.materialTemplate(this.page.id());

  imported(report: SupervisionItemsImportReport) {
    this.importing.set(false);
    this.toast.success(`حُفظت مواد الملف (${report.total})`, 'upload');
    this.page.load();
  }

  saved(report: SupervisionMaterialReport) {
    this.editing.set(false);
    this.page.show(report);
  }

  async remove(report: SupervisionMaterialReport) {
    const { id, number, contract } = report.document;
    const sure = await this.confirm.ask(
      `حذف التقرير ${number} ومواده؟ لا يمكن التراجع عنه.`,
      'حذف',
      'حذف تقرير المواد',
      'delete',
    );
    if (sure)
      this.page.act(
        'delete',
        this.service.removeMaterial(id),
        'حُذف التقرير',
        () =>
          this.router.navigate(['/supervision/contracts', contract!.id], {
            queryParams: { tab: this.match() ? 'acceptance' : 'materials' },
          }),
        'delete',
      );
  }
}
