import { Component, ElementRef, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { daysAr } from '@core/utils/arabic-count';
import { integer, maxDecimals } from '@core/utils/validators';
import { ActionButton } from '@shared/ui/action-button';
import { Alert } from '@shared/ui/alert';
import { EmptyState } from '@shared/ui/empty-state';
import { PageForm } from '@shared/ui/page-form';
import { PageHeader } from '@shared/ui/page-header';
import { Pager } from '@shared/ui/pager';
import { ToastService } from '@shared/ui/toast.service';
import { trackRequest } from '@shared/ui/track-request';
import { ExcelImport } from '../../components/common/excel-import';
import {
  SupervisionBidsService,
  SupervisionTendersService,
} from '../../data-access/supervision-tenders.service';
import {
  Currency,
  SupervisionBidPrice,
  SupervisionItemsImportReport,
} from '../../data-access/supervision.models';
import { BidRecord, bidRecords } from '../../utils/bid-record';
import { itemMatch } from '../../utils/item-match';
import { lineTotal } from '../../utils/line-total';
import { PagedRows } from '../../utils/paged-rows';
import { formReady } from '../../utils/reveal-invalid';
import { AmountPipe, QuantityPipe } from '../../utils/supervision-format';
import { moneyValidators } from '../../utils/tender-form';

const MAX_UNIT_PRICE = 999_999_999_999;
const MAX_DAYS = 3650;

const priceForm = (item: SupervisionBidPrice) =>
  new FormGroup({
    item: new FormControl(item, { nonNullable: true }),
    unitPrice: new FormControl(item.unitPrice, [
      Validators.min(0),
      Validators.max(MAX_UNIT_PRICE),
      maxDecimals(2),
    ]),
  });
type PriceForm = ReturnType<typeof priceForm>;

/**
 * المغلف المالي لعرض: أسعار البنود المطروحة كلها، أو السعر الإجمالي وحده. الإجمالي الفارغ يتبع مجموع البنود، والمكتوب
 * يبقى كما كتبه العارض ولو خالفه.
 */
@Component({
  selector: 'app-bid-prices-page',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    ActionButton,
    Alert,
    EmptyState,
    PageForm,
    PageHeader,
    Pager,
    ExcelImport,
    AmountPipe,
    QuantityPipe,
  ],
  templateUrl: './bid-prices-page.html',
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/form-sections.scss',
    '../../../../shared/styles/list-tools.scss',
    '../../styles/supervision.scss',
    '../../styles/item-grid.scss',
  ],
  styles: [
    `
    .row { grid-template-columns: minmax(0, 2.4fr) minmax(0, 1fr) minmax(0, 1fr); }
    @media (max-width: 760px) { .row { grid-template-columns: repeat(2, minmax(0, 1fr)); } .fixed { grid-column: 1 / -1; } }
  `,
  ],
})
export class BidPricesPage {
  private service = inject(SupervisionBidsService);
  private tenders = inject(SupervisionTendersService);
  private router = inject(Router);
  private toast = inject(ToastService);
  private host = inject<ElementRef<HTMLElement>>(ElementRef);
  private fetch = bidRecords();

  id = Number(inject(ActivatedRoute).snapshot.paramMap.get('id')) || 0;
  record = signal<BidRecord | null>(null);
  loading = signal(false);
  loadError = signal('');
  saving = signal(false);
  error = signal('');
  importing = signal(false);
  search = signal('');
  daysAr = daysAr;

  form = new FormGroup({
    items: new FormArray<PriceForm>([]),
    /** فارغ = مجموع البنود */
    price: new FormControl<number | null>(null, moneyValidators),
    durationDays: new FormControl<number | null>(null, [
      Validators.min(1),
      Validators.max(MAX_DAYS),
      integer,
    ]),
    offerNotes: new FormControl('', { nonNullable: true }),
  });
  lines = new PagedRows(this.form.controls.items);
  private value = toSignal(this.form.valueChanges);

  /** ما سُعّر من البنود ومجموعه، والسعر الذي سيُحفظ */
  totals = computed(() => {
    this.value();
    const rows = this.lines.all().map((row) => row.getRawValue());
    const priced = rows.filter((row) => row.unitPrice !== null);
    const items = priced.reduce((sum, r) => sum + lineTotal(r.item.quantity, r.unitPrice), 0);
    const written = this.form.controls.price.value;
    return {
      priced: priced.length,
      missing: priced.length ? rows.length - priced.length : 0,
      items,
      price: written ?? (priced.length ? items : null),
      differs: written !== null && priced.length > 0 && Math.abs(written - items) >= 0.01,
    };
  });
  /** أول سعر في العملية: يُقفل به السعر السري والمحاضر السابقة */
  firstPrice = computed(() => !!this.record()?.tender.bids.every((b) => b.price === null));
  currencySymbol = computed(() => (this.record()?.tender.currency === Currency.Usd ? '$' : 'ل.س'));

  send = (file: File, dryRun: boolean) => this.service.importPrices(this.id, file, dryRun);
  template = () => this.tenders.exportItems(this.record()!.tender.id);

  constructor() {
    this.load();
  }

  load() {
    trackRequest(this.fetch(this.id), this.loading, this.loadError, (record) => {
      const { bid } = record;
      if (!bid.canEnterPrice) {
        this.toast.info('لا يُدخل سعر هذا العرض الآن.');
        this.router.navigate(['/supervision/bids', bid.id]);
        return;
      }
      this.record.set(record);
      this.lines.replace(bid.prices.map(priceForm));
      const { price, durationDays, offerNotes } = this.form.controls;
      price.setValue(bid.price === bid.itemsTotal ? null : bid.price);
      durationDays.setValue(bid.durationDays);
      offerNotes.setValue(bid.offerNotes ?? '');
      this.form.markAsPristine();
    });
  }

  find(term: string) {
    this.search.set(term);
    this.lines.filter(itemMatch(term));
  }

  rowTotal(row: PriceForm) {
    const { item, unitPrice } = row.getRawValue();
    return unitPrice === null ? null : lineTotal(item.quantity, unitPrice);
  }

  save() {
    if (this.saving()) return;
    this.error.set('');
    const items = this.form.controls.items;
    if (items.invalid) {
      const bad = this.lines.openInvalid(() => formReady(this.form, this.host));
      this.search.set('');
      this.error.set(`راجع سعر البند ${items.at(bad - 1).controls.item.value.code} قبل الحفظ`);
      return;
    }
    if (!formReady(this.form, this.host)) return;
    const { missing, price, priced } = this.totals();
    if (missing) {
      this.error.set(
        `بنود بلا سعر: ${missing}. تُسعَّر البنود كلها (0 لما كان بلا مقابل)، أو تُترك كلها فارغة ويُكتب السعر الإجمالي.`,
      );
      this.find('');
      this.lines.filter((row) => row.controls.unitPrice.value === null);
      return;
    }
    if (!price) {
      this.error.set(priced ? 'مجموع البنود صفر. راجع أسعارها.' : 'اكتب سعر العرض قبل الحفظ.');
      return;
    }
    const v = this.form.getRawValue();
    const body = {
      price: v.price,
      durationDays: v.durationDays,
      offerNotes: v.offerNotes.trim() || null,
      items: priced
        ? v.items.map((r) => ({ boqItemId: r.item.boqItemId, unitPrice: r.unitPrice! }))
        : [],
      rowVersion: this.record()!.bid.rowVersion,
    };
    trackRequest(this.service.price(this.id, body), this.saving, this.error, (saved) => {
      this.form.markAsPristine();
      this.toast.success(`حُفظ سعر ${saved.contractorName}`, 'save');
      this.router.navigate(['/supervision/tenders', saved.tenderId], {
        queryParams: { tab: 'bids' },
      });
    });
  }

  imported(report: SupervisionItemsImportReport) {
    this.importing.set(false);
    this.toast.success(`استُوردت أسعار ${report.valid} من البنود`, 'upload');
    this.load();
  }
}
