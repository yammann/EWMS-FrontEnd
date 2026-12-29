import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { daysAr } from '@core/utils/arabic-count';
import { Pagination } from '@core/utils/pagination';
import { ActionIcon } from '@shared/ui/action-icon';
import { Alert } from '@shared/ui/alert';
import { ConfirmService } from '@shared/ui/confirm.service';
import { DeleteActionContent } from '@shared/ui/delete-action-content';
import { EmptyState } from '@shared/ui/empty-state';
import { Icon } from '@shared/ui/icon';
import { Pager } from '@shared/ui/pager';
import { ReasonDialog } from '@shared/ui/reason-dialog';
import { ChecklistAnswers } from '../../components/common/checklist-answers';
import { PageTabs } from '../../components/common/page-tabs';
import { SupervisionAttachments } from '../../components/common/supervision-attachments';
import { SupervisionChip } from '../../components/common/supervision-chip';
import { GuaranteesList } from '../../components/guarantees/guarantees-list';
import { BidFormDialog } from '../../components/tenders/bid-form-dialog';
import { SupervisionAccess } from '../../data-access/supervision-access';
import { SupervisionBidsService } from '../../data-access/supervision-tenders.service';
import {
  SupervisionBid,
  SupervisionOwner,
  TenderPhase,
} from '../../data-access/supervision.models';
import { BidRecord, bidRecords } from '../../utils/bid-record';
import { PageTab, activeTab } from '../../utils/page-tabs';
import { RecordPage } from '../../utils/record-page';
import { AmountPipe, PercentPipe, QuantityPipe } from '../../utils/supervision-format';

/** عرض مقاول واحد: سجل استلامه، ونتائجه وسعره، وتأمينه الأولي، ومرفقاته */
@Component({
  selector: 'app-bid-page',
  imports: [
    DatePipe,
    RouterLink,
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
    ChecklistAnswers,
    GuaranteesList,
    PageTabs,
    SupervisionAttachments,
    SupervisionChip,
  ],
  templateUrl: './bid-page.html',
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/list-tools.scss',
    '../../styles/supervision.scss',
  ],
})
export class BidPage {
  private service = inject(SupervisionBidsService);
  private router = inject(Router);
  private confirm = inject(ConfirmService);

  can = inject(SupervisionAccess).can;
  owner = SupervisionOwner.Bid;
  daysAr = daysAr;
  editing = signal(false);
  withdrawing = signal(false);

  page = new RecordPage<BidRecord>({
    fetch: bidRecords(),
    keys: (id, record) => [
      `SupervisionBid:${id}`,
      ...(record ? [`SupervisionTender:${record.tender.id}`] : []),
    ],
  });
  /** تأمين العرض: المطلوب منه والمحجوز */
  guarantee = computed(() => {
    const record = this.page.record();
    if (!record) return null;
    const { bid, tender } = record;
    return {
      id: bid.id,
      contractorName: bid.contractorName,
      currency: tender.currency,
      required: tender.initialGuaranteeAmount,
      held: bid.guaranteeHeld,
      exempt: bid.guaranteeExempt,
      canAdd: bid.canAddGuarantee,
    };
  });

  /** ما قُيّم من مغلفاته: علامة كل معيار، ومجموعها أمام حد النجاح */
  cards = computed(() => {
    const record = this.page.record();
    if (!record) return [];
    const { bid, tender } = record;
    const card = (phase: number, heading: string, total: number | null, pass: number | null) => {
      const rows = bid.scores.filter((s) => s.phase === phase);
      const max = rows.reduce((sum, s) => sum + s.maxScore, 0);
      return { heading, total, pass, max, rows, evaluated: rows.some((s) => s.score !== null) };
    };
    return [
      card(TenderPhase.Documents, 'الوثائق', bid.docsScore, tender.docsPassScore),
      card(TenderPhase.Technical, 'المغلف الفني', bid.technicalScore, tender.technicalPassScore),
    ].filter((c) => c.evaluated);
  });

  tabs = computed<PageTab[]>(() =>
    this.page.record()
      ? [
          { id: 'data', label: 'البيانات' },
          ...(this.cards().length ? [{ id: 'evaluation', label: 'التقييم' }] : []),
          ...(this.page.record()!.bid.price !== null ? [{ id: 'price', label: 'السعر' }] : []),
          ...(this.can().viewGuarantees ? [{ id: 'guarantees', label: 'التأمين الأولي' }] : []),
          { id: 'attachments', label: 'المرفقات' },
        ]
      : [],
  );
  tab = activeTab(this.tabs);
  /** أسعار بنوده، على صفحات */
  prices = new Pagination(() => this.page.record()?.bid.prices ?? []);

  edited() {
    this.editing.set(false);
    this.page.load();
  }

  withdraw(bid: SupervisionBid, reason: string) {
    this.page.act(
      'withdraw',
      this.service.withdraw(bid.id, { withdraw: true, reason, rowVersion: bid.rowVersion }),
      'سُجّل انسحاب العرض',
      () => {
        this.withdrawing.set(false);
        this.page.load();
      },
    );
  }

  async undoWithdraw(bid: SupervisionBid) {
    const sure = await this.confirm.ask(
      'يعود العرض إلى المنافسة بما سُجّل من علاماته. التراجع عن انسحابه؟',
      'تراجع عن الانسحاب',
      'التراجع عن الانسحاب',
      'save',
    );
    if (sure)
      this.page.act(
        'undo',
        this.service.withdraw(bid.id, { withdraw: false, rowVersion: bid.rowVersion }),
        'عاد العرض إلى المنافسة',
      );
  }

  async remove(bid: SupervisionBid) {
    const sure = await this.confirm.ask(
      `حذف عرض «${bid.contractorName}» من سجل الاستلام؟ لا يمكن التراجع عنه.`,
      'حذف',
      'حذف العرض',
      'delete',
    );
    if (sure)
      this.page.act(
        'delete',
        this.service.remove(bid.id),
        'حُذف العرض',
        () =>
          this.router.navigate(['/supervision/tenders', bid.tenderId], {
            queryParams: { tab: 'bids' },
          }),
        'delete',
      );
  }
}
