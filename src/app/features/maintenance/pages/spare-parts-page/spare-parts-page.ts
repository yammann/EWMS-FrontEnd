import { Component, computed, inject, signal } from '@angular/core';
import { RowActions } from '@shared/ui/row-actions';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Subject, debounceTime } from 'rxjs';
import { MaintenanceService } from '../../data-access/maintenance.service';
import { NotificationService } from '@core/services/notification.service';
import { MaintenanceLookup } from '../../data-access/maintenance.models';
import { NamedRef, SparePart } from '../../data-access/spare-part.models';
import { qty } from '@core/utils/format';
import { ToastService } from '@shared/ui/toast.service';
import { ConfirmService } from '@shared/ui/confirm.service';
import { Pager } from '@shared/ui/pager';
import { SparePartFormDialog } from '../../components/spare-part-form-dialog';
import { SparePartMovements } from '../../components/spare-part-movements';
import { SparePartStockDialog } from '../../components/spare-part-stock-dialog';
import { MoneyPipe, QtyPipe } from '@shared/pipes/format.pipes';
import { Alert } from '@shared/ui/alert';
import { EmptyState } from '@shared/ui/empty-state';
import { PageHeader } from '@shared/ui/page-header';
import { latestRequest } from '@shared/ui/track-request';
import { SearchSelect, SelectOption } from '@shared/ui/search-select';
import { liveReload } from '@core/services/live-reload';

const PAGE_SIZE = 25;

/**
 * مخزون قطع الغيار (api/SpareParts): مخزون لكل قسم — الكمية ومتوسط السعر يتغيّران بالإدخال والصرف والتسوية فقط،
 * وكل حركة في سجل لا يُحذف.
 */
@Component({
  selector: 'app-spare-parts-page',
  imports: [
    SearchSelect,
    SelectOption,
    RowActions,
    PageHeader,
    EmptyState,
    Alert,
    QtyPipe,
    MoneyPipe,
    RouterLink,
    Pager,
    SparePartFormDialog,
    SparePartStockDialog,
    SparePartMovements,
  ],
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/list-tools.scss',
    '../../styles/list-page.scss',
  ],
  templateUrl: './spare-parts-page.html',
  styles: [
    `
    .num { font-variant-numeric: tabular-nums; white-space: nowrap; }
    td small { display: block; color: var(--ink-500); }
    .compat { font-size: var(--text-sm); color: var(--ink-500); max-width: 220px; }
    tr.low td:first-child { box-shadow: inset -3px 0 0 var(--warning-700); }
    .low-badge { display: inline-block; margin-inline-start: 6px; padding: 1px 8px; border-radius: var(--radius-full);
      background: var(--warning-100); color: var(--warning-700); font-size: var(--text-xs); font-weight: 700; }
    .low-toggle { display: inline-flex; align-items: center; gap: 6px; font-size: var(--text-base); cursor: pointer; white-space: nowrap; }
    a.btn { text-decoration: none; }
  `,
  ],
})
export class MaintenanceSparePartsPage {
  /** تحميل الصفحة: كل تحميل يلغي السابق (لا يستبدل ردٌّ متأخر النتيجةَ الأحدث) */
  private latest = latestRequest();
  /** السجل الجاري حذفه (مؤشر على صفه) */
  deletingId = signal<number | null>(null);
  private service = inject(MaintenanceService);
  private toast = inject(ToastService);
  private confirm = inject(ConfirmService);

  can = this.service.can;
  pageSize = PAGE_SIZE;

  departments = signal<NamedRef[]>([]);
  departmentsLoaded = signal(false);
  deviceTypes = signal<MaintenanceLookup[]>([]);
  companies = signal<MaintenanceLookup[]>([]);

  rows = signal<SparePart[]>([]);
  total = signal(0);
  page = signal(1);
  loading = signal(false);
  error = signal('');

  searchText = signal('');
  departmentId = signal(0);
  deviceTypeId = signal(0);
  lowOnly = signal(false);
  hasFilter = computed(
    () =>
      !!(this.searchText().trim() || this.departmentId() || this.deviceTypeId() || this.lowOnly()),
  );

  formOpen = signal(false);
  editing = signal<SparePart | null>(null);
  stock = signal<{ part: SparePart; mode: 'receive' | 'adjust' } | null>(null);
  movements = signal<SparePart | null>(null);

  private search$ = new Subject<void>();

  constructor() {
    // التحديث اللحظي: أي حفظ من أي مستخدم في هذه المجالات يعيد تحميل الصفحة
    liveReload('maintenance', () => this.load());
    this.service.partDepartments().subscribe({
      next: (d) => {
        this.departments.set(d);
        this.departmentsLoaded.set(true);
      },
      error: () => this.departmentsLoaded.set(true),
    });
    // القوائم للتوافق (تحتاج عرض قوائم الصيانة — بدونها يُخفى التوافق فقط)
    this.service
      .lookup('deviceTypes')
      .subscribe({ next: (l) => this.deviceTypes.set(l), error: () => {} });
    this.service
      .lookup('companies')
      .subscribe({ next: (l) => this.companies.set(l), error: () => {} });

    this.search$.pipe(debounceTime(300), takeUntilDestroyed()).subscribe(() => this.reload());

    // من إشعار «تحت الحد الأدنى»: ?part=ID يفتح حركات القطعة
    inject(ActivatedRoute)
      .queryParamMap.pipe(takeUntilDestroyed())
      .subscribe((p) => {
        const id = Number(p.get('part'));
        if (id)
          this.service.part(id).subscribe({
            next: (part) => this.movements.set(part),
            error: (e) => this.toast.error(e.message),
          });
      });
    inject(NotificationService)
      .incoming$.pipe(takeUntilDestroyed())
      .subscribe((n) => {
        if (n.relatedEntityType === 'SparePart') this.load();
      });
    this.load();
  }

  changed() {
    this.search$.next();
  }
  reload() {
    this.page.set(1);
    this.load();
  }
  goTo(page: number) {
    this.page.set(page);
    this.load();
  }

  clearFilters() {
    this.searchText.set('');
    this.departmentId.set(0);
    this.deviceTypeId.set(0);
    this.lowOnly.set(false);
    this.reload();
  }

  load() {
    this.latest(
      this.service.parts({
        search: this.searchText().trim() || undefined,
        departmentId: this.departmentId() || null,
        deviceTypeId: this.deviceTypeId() || null,
        lowStock: this.lowOnly() || undefined,
        page: this.page(),
        pageSize: PAGE_SIZE,
      }),
      this.loading,
      this.error,
      (r) => {
        this.rows.set(r.items);
        this.total.set(r.totalCount);
      },
    );
  }

  compat(p: SparePart) {
    const names = [...p.deviceTypes, ...p.deviceCompanies].map((x) => x.name);
    return names.length ? names.join('، ') : 'عامة';
  }

  openForm(part: SparePart | null) {
    this.editing.set(part);
    this.formOpen.set(true);
  }

  saved(part: SparePart) {
    this.formOpen.set(false);
    this.toast.success(
      this.editing() ? 'تم حفظ القطعة' : `أُضيفت «${part.name}» — استخدم «إدخال» لاستلام الكمية`,
    );
    this.load();
  }

  stockSaved(part: SparePart, mode: 'receive' | 'adjust') {
    this.stock.set(null);
    this.toast.success(
      `${mode === 'receive' ? 'تم الإدخال' : 'تمت التسوية'} — الرصيد ${qty(part.quantity)} ${part.unit}`,
    );
    this.load();
  }

  async remove(part: SparePart) {
    if (!(await this.confirm.ask(`حذف «${part.name}»؟ لا تُحذف قطعة لها حركات مخزون.`, 'حذف')))
      return;
    this.deletingId.set(part.id);
    this.service.deletePart(part.id).subscribe({
      next: (r) => {
        this.deletingId.set(null);
        this.toast.success(r.message);
        this.load();
      },
      error: (e) => {
        this.deletingId.set(null);
        this.toast.error(e.message);
      },
    });
  }
}
