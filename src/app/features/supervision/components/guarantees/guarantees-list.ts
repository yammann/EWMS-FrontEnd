import { DatePipe } from '@angular/common';
import {
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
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
import { sinceDays } from '../../utils/counts';
import { orgBranches } from '../../utils/org-branches';
import { PagedList } from '../../utils/paged-list';
import { AmountPipe } from '../../utils/supervision-format';
import { UrlFilters } from '../../utils/url-filters';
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
  sinceDays = sinceDays;

  search = signal('');
  status = signal(0);
  kind = signal(0);
  branchId = signal(0);
  soon = signal(false);
  currency = signal(0);
  /** قسم من المحجوزة كما تعدّه اللوحة؛ فارغ = الكل */
  state = signal('');
  /** مدى «تنتهي قريباً» الآتي من اللوحة؛ 0 = المعتاد */
  days = signal(0);
  currencies = this.lookups.enum('currency');
  /** التأمين المفتوح من الرابط (?guarantee=، من مواعيد المتابعة): لا صفحة له، فتُفتح نافذته فوق القائمة */
  private linked = signal(0);
  private url = new UrlFilters(
    {
      q: this.search,
      status: this.status,
      kind: this.kind,
      branch: this.branchId,
      soon: this.soon,
      currency: this.currency,
      state: this.state,
      days: this.days,
      guarantee: this.linked,
    },
    () => !this.scoped(),
  );
  private filter = computed(() => ({
    search: this.search().trim() || null,
    status: this.status() || null,
    kind: this.kind() || null,
    branchId: this.branchId() || null,
    currency: this.currency() || null,
    ...this.stateFilter(),
  }));

  /** الأقسام الثلاثة لا تتقاطع، فيفتح كل رقم في اللوحة قائمةً بعدده */
  private stateFilter() {
    const within = this.soon() ? SOON_DAYS : null;
    switch (this.state()) {
      case 'releasable':
        return { releasable: true, expired: null, expiringWithinDays: within };
      case 'expired':
        return { releasable: false, expired: true, expiringWithinDays: within };
      case 'expiring':
        return { releasable: false, expired: false, expiringWithinDays: this.days() || SOON_DAYS };
      default:
        return { releasable: null, expired: null, expiringWithinDays: within };
    }
  }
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

  constructor() {
    effect(() => {
      const id = this.linked();
      if (id) untracked(() => this.openLinked(id));
    });
  }

  private openLinked(id: number) {
    this.service.guarantee(id).subscribe({
      next: (g) => this.opened.set(g),
      error: (e) => {
        this.linked.set(0);
        this.toast.error(errorMessage(e, 'تعذّر فتح التأمين'));
      },
    });
  }

  close() {
    this.opened.set(null);
    this.linked.set(0);
  }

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
    this.close();
    this.refresh();
  }

  clear() {
    this.url.clear();
  }

  private refresh() {
    this.list.load();
    this.changed.emit();
  }
}
