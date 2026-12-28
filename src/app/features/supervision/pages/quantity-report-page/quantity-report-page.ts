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
import { QuantityFormDialog } from '../../components/quantities/quantity-form-dialog';
import { SupervisionReportsService } from '../../data-access/supervision-reports.service';
import {
  AttachmentKind,
  DocumentKind,
  DocumentStatus,
  SupervisionItemsImportReport,
  SupervisionOwner,
  SupervisionQuantityLine,
  SupervisionQuantityReport,
} from '../../data-access/supervision.models';
import { RecordPage } from '../../utils/record-page';
import { AmountPipe, PercentPipe, QuantityPipe } from '../../utils/supervision-format';

/**
 * محضر حصر الكميات P_04: فترته وطريقة كمياته، والنسبة المكتوبة بجانب المحسوبة، ثم كميات كل بند كما كتبها كل طرف وما
 * بلغه إجماليه. الكميات تُدخل في شبكتها أو من Excel. وللحصر الفعلي PC_03_02 قياس المساحة وما رفعه المقاول وفارقهما.
 */
@Component({
  selector: 'app-quantity-report-page',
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
    PercentPipe,
    QuantityPipe,
    DocumentHeader,
    DocumentPeople,
    ExcelImport,
    QuantityFormDialog,
    SupervisionAttachments,
  ],
  templateUrl: './quantity-report-page.html',
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/list-tools.scss',
    '../../styles/supervision.scss',
  ],
  styles: [`.description { min-width: 200px; overflow-wrap: anywhere; }`],
})
export class QuantityReportPage {
  private service = inject(SupervisionReportsService);
  private router = inject(Router);
  private confirm = inject(ConfirmService);
  private toast = inject(ToastService);

  owner = SupervisionOwner.Document;
  scan = AttachmentKind.SignedScan;
  archived = DocumentStatus.Archived;
  editing = signal(false);
  importing = signal(false);

  page = new RecordPage<SupervisionQuantityReport>({
    fetch: (id) => this.service.quantity(id),
    keys: (id, report) => [
      `SupervisionDocument:${id}`,
      ...(report ? [`SupervisionContract:${report.document.contract!.id}`] : []),
    ],
  });
  survey = computed(() => this.page.record()?.document.kind === DocumentKind.QuantitySurvey);
  lines = new Pagination<SupervisionQuantityLine>(() => this.page.record()?.lines ?? [], {
    size: 25,
  });

  send = (file: File, dryRun: boolean) =>
    this.service.importQuantities(this.page.id(), file, dryRun);
  template = () => this.service.quantityTemplate(this.page.id());

  /** ما قاسه فريق المساحة ناقص ما رفعه المقاول */
  gap = ({ surveyQuantity, contractorQuantity }: SupervisionQuantityLine) =>
    surveyQuantity === null || contractorQuantity === null
      ? null
      : surveyQuantity - contractorQuantity;

  imported(report: SupervisionItemsImportReport) {
    this.importing.set(false);
    this.toast.success(`حُفظت كميات الملف (${report.total})`, 'upload');
    this.page.load();
  }

  saved(report: SupervisionQuantityReport) {
    this.editing.set(false);
    this.page.show(report);
  }

  async remove(report: SupervisionQuantityReport) {
    const { id, number, contract } = report.document;
    const sure = await this.confirm.ask(
      `حذف المحضر ${number} وكمياته؟ لا يمكن التراجع عنه.`,
      'حذف',
      'حذف محضر الحصر',
      'delete',
    );
    if (sure)
      this.page.act(
        'delete',
        this.service.removeQuantity(id),
        'حُذف المحضر',
        () =>
          this.router.navigate(['/supervision/contracts', contract!.id], {
            queryParams: { tab: this.survey() ? 'acceptance' : 'quantities' },
          }),
        'delete',
      );
  }
}
