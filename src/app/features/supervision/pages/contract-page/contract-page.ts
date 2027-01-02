import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { daysAr } from '@core/utils/arabic-count';
import { Pagination } from '@core/utils/pagination';
import { ActionButton } from '@shared/ui/action-button';
import { ActionIcon } from '@shared/ui/action-icon';
import { Alert } from '@shared/ui/alert';
import { ConfirmService } from '@shared/ui/confirm.service';
import { DeleteActionContent } from '@shared/ui/delete-action-content';
import { EmptyState } from '@shared/ui/empty-state';
import { Icon } from '@shared/ui/icon';
import { Pager } from '@shared/ui/pager';
import { ReasonDialog } from '@shared/ui/reason-dialog';
import { ToastService } from '@shared/ui/toast.service';
import { ExcelImport } from '../../components/common/excel-import';
import { PageTabs } from '../../components/common/page-tabs';
import { ProgressAxis } from '../../components/common/progress-axis';
import { ProjectChain } from '../../components/common/project-chain';
import { AcceptanceSteps } from '../../components/acceptance/acceptance-steps';
import { ChangeFormDialog } from '../../components/changes/change-form-dialog';
import { ChangesList } from '../../components/changes/changes-list';
import { ChangeLimitBars } from '../../components/changes/limit-bars';
import { WarningFormDialog } from '../../components/changes/warning-form-dialog';
import { WarningsList } from '../../components/changes/warnings-list';
import { SupervisionAttachments } from '../../components/common/supervision-attachments';
import { SupervisionChip } from '../../components/common/supervision-chip';
import { SupervisionTermsFacts } from '../../components/common/terms-facts';
import { ContractChecklist } from '../../components/contracts/contract-checklist';
import { ContractDateDialog } from '../../components/contracts/contract-date-dialog';
import { DocumentFormDialog } from '../../components/documents/document-form-dialog';
import { ExchangeRateDialog } from '../../components/contracts/exchange-rate-dialog';
import { DocumentsList } from '../../components/documents/documents-list';
import { FindingsList } from '../../components/findings/findings-list';
import { GuaranteesList } from '../../components/guarantees/guarantees-list';
import { MaterialsList } from '../../components/materials/materials-list';
import { QuantitiesList } from '../../components/quantities/quantities-list';
import { QuantitySummaryPanel } from '../../components/quantities/quantity-summary-panel';
import { VisitsList } from '../../components/visits/visits-list';
import { SupervisionAccess } from '../../data-access/supervision-access';
import { SupervisionBoqsService } from '../../data-access/supervision-boqs.service';
import {
  ContractReasonAction,
  SupervisionContractsService,
} from '../../data-access/supervision-contracts.service';
import {
  AttachmentKind,
  Currency,
  DocumentKind,
  SupervisionContract,
  SupervisionContractItem,
  SupervisionDocument,
  SupervisionItemsImportReport,
  SupervisionOwner,
} from '../../data-access/supervision.models';
import { documentLink, takesAcceptance } from '../../utils/document-kinds';
import { PageTab, activeTab } from '../../utils/page-tabs';
import { ChainRun } from '../../utils/project-next-step';
import { RecordPage } from '../../utils/record-page';
import { AmountPipe, QuantityPipe } from '../../utils/supervision-format';

const REASONS: Record<
  ContractReasonAction,
  { heading: string; hint: string; label: string; done: string }
> = {
  ReturnToPreparation: {
    heading: 'إعادة العقد إلى الإعداد',
    hint: 'يُمسح تاريخا التوقيع والتصديق، ويعود العقد قابلاً للتعديل.',
    label: 'إعادة إلى الإعداد',
    done: 'أُعيد العقد إلى الإعداد',
  },
  Cancel: {
    heading: 'إلغاء العقد',
    hint: 'يُلغى العقد قبل مباشرته، وتعود كميات بنوده إلى المتبقي في جدول الكميات. لا تراجع عن الإلغاء.',
    label: 'إلغاء العقد',
    done: 'أُلغي العقد',
  },
  Terminate: {
    heading: 'فسخ العقد',
    hint: 'ينتهي العقد بفسخه، ويبقى القرار في تأميناته ممكناً. لا تراجع عن الفسخ.',
    label: 'فسخ العقد',
    done: 'فُسخ العقد',
  },
};

/**
 * صفحة العقد، مركز العمل عليه: سيره وخطوته التالية، ثم مدته وإنجازه على محور واحد، ثم تنبيهاته، ثم تبويباته.
 * الأزرار من أعلام can… التي يعيدها الخادم مع العقد.
 */
@Component({
  selector: 'app-contract-page',
  imports: [
    DatePipe,
    RouterLink,
    ActionButton,
    ActionIcon,
    Alert,
    DeleteActionContent,
    EmptyState,
    Icon,
    Pager,
    ReasonDialog,
    AmountPipe,
    QuantityPipe,
    AcceptanceSteps,
    ChangeFormDialog,
    ChangeLimitBars,
    ChangesList,
    WarningFormDialog,
    WarningsList,
    ContractChecklist,
    ContractDateDialog,
    DocumentFormDialog,
    DocumentsList,
    ExchangeRateDialog,
    FindingsList,
    MaterialsList,
    QuantitiesList,
    QuantitySummaryPanel,
    VisitsList,
    ExcelImport,
    GuaranteesList,
    PageTabs,
    ProgressAxis,
    ProjectChain,
    SupervisionAttachments,
    SupervisionChip,
    SupervisionTermsFacts,
  ],
  templateUrl: './contract-page.html',
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/list-tools.scss',
    '../../styles/supervision.scss',
  ],
  styles: [
    `
    .course { display: grid; gap: 20px; }
    .description { min-width: 220px; white-space: pre-line; overflow-wrap: anywhere; }
  `,
  ],
})
export class ContractPage {
  private service = inject(SupervisionContractsService);
  private boqs = inject(SupervisionBoqsService);
  private router = inject(Router);
  private confirm = inject(ConfirmService);
  private toast = inject(ToastService);

  can = inject(SupervisionAccess).can;
  owner = SupervisionOwner.Contract;
  letter = AttachmentKind.Letter;
  usd = Currency.Usd;
  daysAr = daysAr;
  reasons = REASONS;
  dating = signal<'sign' | 'certify' | null>(null);
  asking = signal<ContractReasonAction | null>(null);
  importing = signal(false);
  rating = signal(false);
  /** إضافة أمر المباشرة من سطر «الخطوة التالية» */
  commencing = signal(false);
  readonly commencement = DocumentKind.Commencement;
  /** أمر تغيير أو إنذار من رأس الصفحة */
  adding = signal<'change' | 'warning' | null>(null);
  presetReason = signal(0);

  page = new RecordPage<SupervisionContract>({
    fetch: (id) => this.service.get(id),
    keys: (id) => [`SupervisionContract:${id}`],
  });
  items = new Pagination<SupervisionContractItem>(() => this.page.record()?.items ?? [], {
    size: 25,
  });
  linked = computed(() => !!this.page.record()?.items.some((i) => i.boqItemId));

  tabs = computed<PageTab[]>(() =>
    this.page.record()
      ? [
          { id: 'data', label: 'البيانات والبنود' },
          ...(this.can().viewGuarantees ? [{ id: 'guarantees', label: 'الكفالات' }] : []),
          ...(this.can().viewVisits ? [{ id: 'visits', label: 'الزيارات' }] : []),
          ...(this.can().viewAllVisits ? [{ id: 'findings', label: 'الملاحظات' }] : []),
          ...(this.can().viewQuantities ? [{ id: 'quantities', label: 'الكميات المنفذة' }] : []),
          ...(this.can().viewMaterials ? [{ id: 'materials', label: 'مطابقة المواد' }] : []),
          ...(this.can().viewDocuments ? [{ id: 'documents', label: 'الوثائق' }] : []),
          ...(this.can().viewChanges ? [{ id: 'changes', label: 'أوامر التغيير' }] : []),
          ...(this.can().viewWarnings ? [{ id: 'warnings', label: 'الإنذارات' }] : []),
          ...(takesAcceptance(this.page.record()!)
            ? [{ id: 'acceptance', label: 'الاستلام' }]
            : []),
          { id: 'checklist', label: 'التحقق قبل التوقيع' },
          { id: 'attachments', label: 'المرفقات' },
        ]
      : [],
  );
  tab = activeTab(this.tabs);

  /** البند مع عقود المشروع الأخرى أكبر من كمية الجدول */
  over(item: SupervisionContractItem) {
    return (
      item.boqQuantity !== null &&
      item.currentQuantity + (item.otherContractsQuantity ?? 0) > item.boqQuantity
    );
  }

  /** الخطوة التالية التي تُنفَّذ في نافذة هنا */
  runStep(step: ChainRun) {
    if (step === 'sign' || step === 'certify') this.dating.set(step);
    else if (step === 'commence') this.commencing.set(true);
  }

  commenced(doc: SupervisionDocument) {
    this.commencing.set(false);
    void this.router.navigate(documentLink(doc));
  }

  warn(reason: number) {
    this.presetReason.set(reason);
    this.adding.set('warning');
  }

  added(doc: SupervisionDocument) {
    this.adding.set(null);
    void this.router.navigate(documentLink(doc));
  }

  dated(contract: SupervisionContract) {
    this.dating.set(null);
    this.page.show(contract);
  }

  openRate() {
    this.page.actionError.set('');
    this.rating.set(true);
  }

  saveRate(c: SupervisionContract, rate: number | null) {
    if (rate === null) return;
    this.page.act(
      'rate',
      this.service.setExchangeRate(c.id, { usdToSypRate: rate, rowVersion: c.rowVersion }),
      'حُفظ سعر الصرف',
      (contract) => {
        this.rating.set(false);
        this.page.show(contract);
      },
    );
  }

  ask(action: ContractReasonAction) {
    this.page.actionError.set('');
    this.asking.set(action);
  }

  withReason(action: ContractReasonAction, reason: string) {
    const c = this.page.record();
    if (!c) return;
    this.page.act(
      action,
      this.service.withReason(c.id, action, { reason, rowVersion: c.rowVersion }),
      REASONS[action].done,
      (contract) => {
        this.asking.set(null);
        this.page.show(contract);
      },
    );
  }

  send = (file: File, dryRun: boolean) =>
    this.service.importItems(this.page.record()!.id, file, dryRun);
  template = () => this.boqs.template();

  imported(report: SupervisionItemsImportReport) {
    this.importing.set(false);
    this.toast.success(`حلّت بنود الملف محل بنود العقد (${report.total})`, 'upload');
    this.page.load();
  }

  async remove(c: SupervisionContract) {
    const sure = await this.confirm.ask(
      `حذف العقد «${c.title}» وبنوده؟ لا يمكن التراجع عنه.`,
      'حذف',
      'حذف العقد',
      'delete',
    );
    if (sure)
      this.page.act(
        'delete',
        this.service.remove(c.id),
        'حُذف العقد',
        () =>
          this.can().viewProjects
            ? this.router.navigate(['/supervision/projects', c.projectId], {
                queryParams: { tab: 'contracts' },
              })
            : this.router.navigate(['/supervision/contracts']),
        'delete',
      );
  }
}
