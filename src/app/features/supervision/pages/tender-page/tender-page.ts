import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { daysAr } from '@core/utils/arabic-count';
import { saveBlob } from '@core/utils/download';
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
import { NextStepLine } from '../../components/common/next-step-line';
import { PageTabs } from '../../components/common/page-tabs';
import { StepTrack } from '../../components/common/step-track';
import { SupervisionAttachments } from '../../components/common/supervision-attachments';
import { SupervisionChip } from '../../components/common/supervision-chip';
import { SupervisionTermsFacts } from '../../components/common/terms-facts';
import { DocumentFormDialog } from '../../components/documents/document-form-dialog';
import { GuaranteesList } from '../../components/guarantees/guarantees-list';
import { BidFormDialog } from '../../components/tenders/bid-form-dialog';
import { BidsTable } from '../../components/tenders/bids-table';
import { SessionFormDialog } from '../../components/tenders/session-form-dialog';
import { TenderAnnounceDialog } from '../../components/tenders/tender-announce-dialog';
import { TenderExtendDialog } from '../../components/tenders/tender-extend-dialog';
import { TenderPapers } from '../../components/tenders/tender-papers';
import { TenderSecretDialog } from '../../components/tenders/tender-secret-dialog';
import { SupervisionAccess } from '../../data-access/supervision-access';
import {
  SupervisionTendersService,
  TenderReasonAction,
} from '../../data-access/supervision-tenders.service';
import {
  DocumentKind,
  SupervisionBid,
  SupervisionDocument,
  SupervisionOwner,
  SupervisionTender,
  SupervisionTenderItem,
  TenderPhase,
} from '../../data-access/supervision.models';
import { documentLink } from '../../utils/document-kinds';
import { PageTab, activeTab } from '../../utils/page-tabs';
import { RecordPage } from '../../utils/record-page';
import { AmountPipe, PercentPipe, QuantityPipe } from '../../utils/supervision-format';
import { TenderRun, tenderNextStep } from '../../utils/tender-next-step';
import { hasDocuments, hasTechnical, tenderSteps } from '../../utils/tender-steps';

/** ما يُنفَّذ بسبب مكتوب: نافذته ورسالة نجاحه */
const REASONS = {
  ReturnToDraft: {
    heading: 'إعادة الطلب إلى مسودة',
    label: 'إعادة إلى مسودة',
    hint: 'يُسمح بتعديل الطلب من جديد، ثم يحتاج اعتماداً جديداً.',
    done: 'أُعيد الطلب إلى مسودة',
  },
} as const satisfies Partial<Record<TenderReasonAction, object>>;
type Reasoned = keyof typeof REASONS;

/** خطوة بلا بيانات، يُسأل المستخدم قبلها */
const STEPS = {
  approve: {
    step: 'Approve',
    label: 'اعتماد الطلب',
    question: 'لا يُعدَّل الطلب بعد اعتماده، ويُعلن عنه من يملك صلاحية الإعلان. اعتماده؟',
    done: 'اعتُمد الطلب',
  },
  open: {
    step: 'StartOpening',
    label: 'بدء فتح العروض',
    question: 'يُغلق سجل الاستلام، فلا يُسجَّل عرض ولا يُعدَّل بعده. بدء فتح العروض؟',
    done: 'بدأ فتح العروض',
  },
  financial: {
    step: 'OpenFinancial',
    label: 'فتح المالي',
    question: 'تُفتح المغلفات المالية لمن نجح فنياً. فتح المالي؟',
    done: 'فُتحت المغلفات المالية',
  },
} as const satisfies Partial<Record<TenderRun, object>>;

/** عملية تعاقد واحدة: أين وصلت في مسارها، وما طُلب وشروطه وبنوده ومعاييره */
@Component({
  selector: 'app-tender-page',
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
    PercentPipe,
    QuantityPipe,
    BidFormDialog,
    BidsTable,
    DocumentFormDialog,
    GuaranteesList,
    NextStepLine,
    PageTabs,
    SessionFormDialog,
    StepTrack,
    SupervisionAttachments,
    SupervisionChip,
    SupervisionTermsFacts,
    TenderAnnounceDialog,
    TenderExtendDialog,
    TenderPapers,
    TenderSecretDialog,
  ],
  templateUrl: './tender-page.html',
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/list-tools.scss',
    '../../styles/supervision.scss',
  ],
  styles: [`.description { min-width: 220px; white-space: pre-line; overflow-wrap: anywhere; }`],
})
export class TenderPage {
  private service = inject(SupervisionTendersService);
  private router = inject(Router);
  private confirm = inject(ConfirmService);

  can = inject(SupervisionAccess).can;
  owner = SupervisionOwner.Tender;
  daysAr = daysAr;
  reasons = REASONS;
  /** النافذة المفتوحة */
  dialog = signal<'announce' | 'extend' | 'secret' | 'receive' | 'session' | 'committee' | null>(
    null,
  );
  asking = signal<Reasoned | null>(null);

  page = new RecordPage<SupervisionTender>({
    fetch: (id) => this.service.get(id),
    keys: (id) => [`SupervisionTender:${id}`],
  });
  items = new Pagination<SupervisionTenderItem>(() => this.page.record()?.items ?? [], {
    size: 25,
  });
  steps = computed(() => {
    const t = this.page.record();
    return t ? tenderSteps(t) : [];
  });
  next = computed(() => {
    const t = this.page.record();
    return t ? tenderNextStep(t) : null;
  });
  priced = computed(() => this.items.items().some((i) => i.estimatedUnitPrice !== null));
  /** معايير كل مرحلة في مسار العملية، وحد نجاحها */
  cards = computed(() => {
    const t = this.page.record();
    if (!t) return [];
    const card = (phase: number, heading: string, pass: number | null) => {
      const rows = t.criteria.filter((c) => c.phase === phase);
      return { heading, pass, rows, total: rows.reduce((sum, c) => sum + c.maxScore, 0) };
    };
    return [
      ...(hasDocuments(t.path)
        ? [card(TenderPhase.Documents, 'معايير الوثائق', t.docsPassScore)]
        : []),
      ...(hasTechnical(t.path)
        ? [card(TenderPhase.Technical, 'المعايير الفنية', t.technicalPassScore)]
        : []),
    ];
  });

  tabs = computed<PageTab[]>(() => {
    const t = this.page.record();
    if (!t) return [];
    return [
      { id: 'data', label: 'البيانات' },
      ...(t.opensAt
        ? [{ id: 'bids', label: t.bidsCount ? `العروض (${t.bidsCount})` : 'العروض' }]
        : []),
      ...(t.papers.length || t.canAddSession ? [{ id: 'papers', label: 'المحاضر والكتب' }] : []),
      { id: 'items', label: 'البنود' },
      ...(hasDocuments(t.path) ? [{ id: 'criteria', label: 'المعايير' }] : []),
      ...(t.bidsCount && this.can().viewGuarantees
        ? [{ id: 'guarantees', label: 'التأمينات الأولية' }]
        : []),
      { id: 'attachments', label: 'المرفقات' },
    ];
  });
  tab = activeTab(this.tabs);

  /** لجنة الفض التي تعقد جلسة المرحلة الجارية */
  committeeKind = computed(() =>
    this.page.record()?.canAddSession === TenderPhase.Financial
      ? DocumentKind.FinancialOpeningCommittee
      : DocumentKind.TechnicalOpeningCommittee,
  );

  runStep(run: TenderRun) {
    if (run === 'approve' || run === 'open' || run === 'financial') void this.confirmStep(run);
    else this.dialog.set(run);
  }

  /** كُتبت وثيقة: تُكمَل وتُرسل للتوقيع من صفحتها */
  written(doc: SupervisionDocument) {
    this.dialog.set(null);
    this.router.navigate(documentLink(doc));
  }

  /** حُفظت خطوة في نافذتها، وعاد الخادم بالعملية */
  stepped(tender: SupervisionTender) {
    this.dialog.set(null);
    this.page.show(tender);
  }

  /** سُجّل عرض: تُفتح صفحته لتأمينه ومرفقاته */
  received(bid: SupervisionBid) {
    this.dialog.set(null);
    this.router.navigate(['/supervision/bids', bid.id]);
  }

  private async confirmStep(run: keyof typeof STEPS) {
    const t = this.page.record();
    if (!t) return;
    const { question, label, step, done } = STEPS[run];
    if (await this.confirm.ask(question, label, label, 'save'))
      this.page.act(run, this.service.step(t.id, step, t.rowVersion), done, (tender) =>
        this.page.show(tender),
      );
  }

  ask(action: Reasoned) {
    this.page.actionError.set('');
    this.asking.set(action);
  }

  withReason(action: Reasoned, reason: string) {
    const t = this.page.record();
    if (!t) return;
    this.page.act(
      action,
      this.service.withReason(t.id, action, { reason, rowVersion: t.rowVersion }),
      REASONS[action].done,
      (tender) => {
        this.asking.set(null);
        this.page.show(tender);
      },
    );
  }

  exportItems(t: SupervisionTender) {
    this.page.act(
      'export',
      this.service.exportItems(t.id),
      'نُزّل ملف البنود',
      (blob) => saveBlob(blob, `بنود-${t.number}.xlsx`),
      'download',
    );
  }

  async remove(t: SupervisionTender) {
    const sure = await this.confirm.ask(
      `حذف طلب التعاقد «${t.title}»؟ لا يمكن التراجع عنه.`,
      'حذف',
      'حذف طلب التعاقد',
      'delete',
    );
    if (sure)
      this.page.act(
        'delete',
        this.service.remove(t.id),
        'حُذف طلب التعاقد',
        () => this.router.navigate(['/supervision/tenders']),
        'delete',
      );
  }
}
