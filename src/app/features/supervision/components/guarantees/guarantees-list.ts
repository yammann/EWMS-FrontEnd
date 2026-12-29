import { DatePipe } from '@angular/common';
import { Component, computed, inject, input, output, signal } from '@angular/core';
import { daysAr } from '@core/utils/arabic-count';
import { Alert } from '@shared/ui/alert';
import { EmptyState } from '@shared/ui/empty-state';
import { errorMessage } from '@shared/ui/error-message';
import { Pager } from '@shared/ui/pager';
import { SearchSelect, SelectOption } from '@shared/ui/search-select';
import { ToastService } from '@shared/ui/toast.service';
import { SupervisionContractsService } from '../../data-access/supervision-contracts.service';
import { SupervisionLookupsService } from '../../data-access/supervision-lookups.service';
import { SupervisionContract, SupervisionGuarantee } from '../../data-access/supervision.models';
import { orgBranches } from '../../utils/org-branches';
import { PagedList } from '../../utils/paged-list';
import { AmountPipe } from '../../utils/supervision-format';
import { SupervisionChip } from '../common/supervision-chip';
import { GuaranteeDecisionDialog } from './guarantee-decision-dialog';
import { GuaranteeDialog } from './guarantee-dialog';
import { GuaranteeBid, GuaranteeFormDialog } from './guarantee-form-dialog';

/** «قرب الانتهاء»: المحجوزة التي تنتهي خلالها، والمنتهية */
const SOON_DAYS = 30;

/** التأمينات والكفالات: كلها في صفحتها، أو تأمينات مشروع أو عقد أو عملية تعاقد أو عرض. النقر على سطر يفتح تفاصيله ومرفقاته وقراره. */
@Component({
  selector: 'app-guarantees-list',
  imports: [
    DatePipe,
    Alert,
    EmptyState,
    Pager,
    SearchSelect,
    SelectOption,
    AmountPipe,
    SupervisionChip,
    GuaranteeDecisionDialog,
    GuaranteeDialog,
    GuaranteeFormDialog,
  ],
  templateUrl: './guarantees-list.html',
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/list-tools.scss',
    '../../styles/supervision.scss',
  ],
  styles: [`:host { display: grid; gap: 20px; }`],
})
export class GuaranteesList {
  private service = inject(SupervisionContractsService);
  private lookups = inject(SupervisionLookupsService);
  private toast = inject(ToastService);

  projectId = input<number | null>(null);
  /** تأمينات عقد واحد: معه زر الإضافة وموقف التأمين النهائي */
  contract = input<SupervisionContract | null>(null);
  /** التأمينات الأولية لعروض عملية تعاقد */
  tenderId = input<number | null>(null);
  /** تأمين عرض واحد: معه زر الإضافة وموقفه من المطلوب */
  bid = input<GuaranteeBid | null>(null);
  heading = input('');
  /** أُضيف تأمين أو تغيّر: موقف العقد أو العرض من تأمينه يُعاد حسابه */
  changed = output<void>();

  kinds = this.lookups.enum('guaranteeKind');
  statuses = this.lookups.enum('guaranteeStatus');
  branches = orgBranches();
  scoped = computed(() => !!(this.projectId() || this.contract() || this.tenderId() || this.bid()));
  canAdd = computed(() => !!(this.contract()?.canAddGuarantee || this.bid()?.canAdd));
  /** صاحب التأمين معروف من الصفحة، فلا يُعاد في كل سطر */
  single = computed(() => !!(this.contract() || this.bid()));
  daysAr = daysAr;

  search = signal('');
  status = signal(0);
  kind = signal(0);
  branchId = signal(0);
  soon = signal(false);
  private filter = computed(() => ({
    search: this.search().trim() || null,
    status: this.status() || null,
    kind: this.kind() || null,
    branchId: this.branchId() || null,
    expiringWithinDays: this.soon() ? SOON_DAYS : null,
  }));
  hasFilter = computed(() => Object.values(this.filter()).some((v) => v !== null));
  list = new PagedList<SupervisionGuarantee>({
    filter: () => ({
      ...this.filter(),
      projectId: this.projectId(),
      contractId: this.contract()?.id ?? null,
      tenderId: this.tenderId(),
      bidId: this.bid()?.id ?? null,
    }),
    fetch: (q) => this.service.guarantees(q),
    keys: () => {
      const owners: [string, number | null | undefined][] = [
        ['SupervisionContract', this.contract()?.id],
        ['SupervisionBid', this.bid()?.id],
        ['SupervisionTender', this.tenderId()],
        ['SupervisionProject', this.projectId()],
      ];
      const owner = owners.find(([, id]) => id);
      return owner ? [`${owner[0]}:${owner[1]}`] : [];
    },
  });

  adding = signal(false);
  opened = signal<SupervisionGuarantee | null>(null);
  editing = signal(false);
  /** القرار الجاري على التأمين المفتوح؛ 0 = لا قرار */
  deciding = signal(0);

  saved(guarantee: SupervisionGuarantee) {
    const added = this.adding();
    this.adding.set(false);
    this.editing.set(false);
    this.deciding.set(0);
    // بعد الإضافة تُفتح تفاصيله لرفع صورة الكفالة
    this.opened.set(guarantee);
    if (added) this.toast.info('ارفع صورة الكفالة من تفاصيلها.');
    this.refresh();
  }

  reread() {
    const id = this.opened()?.id;
    if (!id) return;
    this.service.guarantee(id).subscribe({
      next: (g) => {
        if (this.opened()?.id === id) this.opened.set(g);
      },
      error: (e) => this.toast.error(errorMessage(e, 'تعذّر تحديث التأمين')),
    });
  }

  removed() {
    this.opened.set(null);
    this.refresh();
  }

  clear() {
    this.search.set('');
    this.status.set(0);
    this.kind.set(0);
    this.branchId.set(0);
    this.soon.set(false);
  }

  private refresh() {
    this.list.load();
    this.changed.emit();
  }
}
