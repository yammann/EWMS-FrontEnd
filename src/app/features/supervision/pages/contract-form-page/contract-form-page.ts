import { Component, ElementRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { map, startWith } from 'rxjs';
import { integer, maxDecimals } from '@core/utils/validators';
import { ActionButton } from '@shared/ui/action-button';
import { Alert } from '@shared/ui/alert';
import { EmptyState } from '@shared/ui/empty-state';
import { Icon } from '@shared/ui/icon';
import { PageForm } from '@shared/ui/page-form';
import { PageHeader } from '@shared/ui/page-header';
import { Pager } from '@shared/ui/pager';
import { SearchSelect, SelectOption } from '@shared/ui/search-select';
import { ToastService } from '@shared/ui/toast.service';
import { trackRequest } from '@shared/ui/track-request';
import { SupervisionTermsFields } from '../../components/common/terms-fields';
import { BoqItemsPicker } from '../../components/contracts/boq-items-picker';
import { SupervisionAccess } from '../../data-access/supervision-access';
import { SupervisionContractorsService } from '../../data-access/supervision-contractors.service';
import { SupervisionContractsService } from '../../data-access/supervision-contracts.service';
import { SupervisionLookupsService } from '../../data-access/supervision-lookups.service';
import { SupervisionProjectsService } from '../../data-access/supervision-projects.service';
import { SupervisionSettingsService } from '../../data-access/supervision-settings.service';
import {
  Currency,
  SupervisionBoqItem,
  SupervisionContract,
  SupervisionContractInput,
  SupervisionProject,
} from '../../data-access/supervision.models';
import { PagedRows } from '../../utils/paged-rows';
import { formReady } from '../../utils/reveal-invalid';
import { AmountPipe, QuantityPipe } from '../../utils/supervision-format';
import { termsForm, termsValue } from '../../utils/terms-form';

const MAX_QUANTITY = 999_999_999;
const MAX_PRICE = 999_999_999_999;

/** ما يُعرض مع البند ولا يُرسل: كمية الجدول وما أخذته منها العقود الأخرى */
interface BoqLimit {
  quantity: number;
  others: number;
}
interface RowValue {
  id: number | null;
  boqItemId: number | null;
  code: string;
  description: string;
  unit: string;
  quantity: number | null;
  unitPrice: number | null;
}

const itemForm = (v: Partial<RowValue> = {}, limit: BoqLimit | null = null) => {
  // نص البند المربوط بالجدول من الجدول: يُعرض ولا يُدخل
  const text = (value: string | undefined, max: number) =>
    new FormControl(value ?? '', {
      nonNullable: true,
      validators: v.boqItemId
        ? []
        : [Validators.required, Validators.pattern(/\S/), Validators.maxLength(max)],
    });
  return new FormGroup({
    id: new FormControl(v.id ?? null),
    boqItemId: new FormControl(v.boqItemId ?? null),
    code: text(v.code, 50),
    description: text(v.description, 2000),
    unit: text(v.unit, 30),
    quantity: new FormControl<number | null>(v.quantity ?? null, [
      Validators.required,
      Validators.min(0),
      Validators.max(MAX_QUANTITY),
      maxDecimals(3),
    ]),
    unitPrice: new FormControl<number | null>(v.unitPrice ?? null, [
      Validators.required,
      Validators.min(0),
      Validators.max(MAX_PRICE),
      maxDecimals(2),
    ]),
    limit: new FormControl(limit),
  });
};
type ItemForm = ReturnType<typeof itemForm>;

/**
 * عقد جديد (?project=) أو تعديل عقد قيد الإعداد: المقاول والقيمة والمدة، ثم البنود من جدول الكميات أو خاصة بالعقد،
 * ثم شروطه المالية (تبدأ من إعدادات الفرع). القيمة مجموع البنود ما لم تُكتب.
 */
@Component({
  selector: 'app-contract-form-page',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    ActionButton,
    Alert,
    EmptyState,
    Icon,
    PageForm,
    PageHeader,
    Pager,
    SearchSelect,
    SelectOption,
    AmountPipe,
    QuantityPipe,
    BoqItemsPicker,
    SupervisionTermsFields,
  ],
  templateUrl: './contract-form-page.html',
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/form-sections.scss',
    '../../styles/supervision.scss',
  ],
  styles: [
    `
    form { display: grid; gap: 20px; }
    .item { grid-template-columns: minmax(0, .9fr) minmax(0, 3fr) minmax(0, .7fr) minmax(0, 1fr) minmax(0, 1.1fr) minmax(0, 1.1fr) auto; }
    .item textarea { min-height: 42px; resize: vertical; }
    .item .fixed { grid-column: span 3; display: grid; gap: 2px; align-content: center; }
    .item .fixed .hint { margin: 0; }
    .item .line-total { align-self: center; font-weight: 700; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
    @media (max-width: 1000px) {
      .item { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .item .fixed, .item .wide { grid-column: 1 / -1; }
    }
  `,
  ],
})
export class ContractFormPage {
  private service = inject(SupervisionContractsService);
  private projects = inject(SupervisionProjectsService);
  private settings = inject(SupervisionSettingsService);
  private contractors = inject(SupervisionContractorsService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private toast = inject(ToastService);
  private host = inject<ElementRef<HTMLElement>>(ElementRef);

  can = inject(SupervisionAccess).can;
  currencies = inject(SupervisionLookupsService).enum('currency');
  /** 0 = عقد جديد */
  id = Number(this.route.snapshot.paramMap.get('id')) || 0;
  contract = signal<SupervisionContract | null>(null);
  project = signal<SupervisionProject | null>(null);

  form = new FormGroup({
    projectId: new FormControl(0, { nonNullable: true, validators: Validators.min(1) }),
    contractorId: new FormControl(0, { nonNullable: true, validators: Validators.min(1) }),
    number: new FormControl('', { nonNullable: true }),
    title: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.pattern(/\S/)],
    }),
    scope: new FormControl('', { nonNullable: true }),
    currency: new FormControl<number>(Currency.Usd, { nonNullable: true }),
    usdToSypRate: new FormControl<number | null>(null, [
      Validators.min(0.000001),
      Validators.max(MAX_QUANTITY),
      maxDecimals(6),
    ]),
    /** true = القيمة مجموع البنود وتتبعها */
    followItems: new FormControl(true, { nonNullable: true }),
    value: new FormControl<number | null>(null, [Validators.min(0.01), maxDecimals(2)]),
    durationDays: new FormControl<number | null>(null, [
      Validators.required,
      Validators.min(1),
      Validators.max(3650),
      integer,
    ]),
    paymentTerms: new FormControl('', { nonNullable: true }),
    terms: termsForm(),
    items: new FormArray<ItemForm>([]),
  });
  items = new PagedRows(this.form.controls.items);

  loading = signal(false);
  loadError = signal('');
  termsError = signal('');
  saving = signal(false);
  error = signal('');
  picking = signal(false);
  private follow = toSignal(
    this.form.controls.followItems.valueChanges.pipe(startWith(this.form.value.followItems)),
  );

  total = computed(() => this.items.all().reduce((sum, g) => sum + this.lineTotal(g), 0));
  /** القيمة من البنود: خيار المستخدم، ولا بنود = تُكتب */
  followsItems = computed(() => this.items.count() > 0 && !!this.follow());
  linkedIds = computed(
    () => new Set(this.items.all().flatMap((g) => (g.value.boqItemId ? [g.value.boqItemId] : []))),
  );
  backLink = computed(() =>
    this.id
      ? ['/supervision/contracts', this.id]
      : this.fromProject
        ? ['/supervision/projects', this.fromProject]
        : ['/supervision/contracts'],
  );
  private fromProject = Number(this.route.snapshot.queryParamMap.get('project')) || 0;

  findContractors = (term: string) =>
    this.contractors.options(term).pipe(
      map((list) =>
        list.map((c) => ({
          value: c.id,
          label: c.companyName ? `${c.name} — ${c.companyName}` : c.name,
          // المقاول المحفوظ يبقى ولو أُوقف بعد إضافته، والخادم يرفض اختيار غير المؤهل
          disabled: !c.isEligible && c.id !== this.contract()?.contractorId,
          hint: c.isEligible
            ? c.warnings.join('، ') || null
            : `${c.statusName}: ${c.statusReason ?? ''}`,
        })),
      ),
    );
  findProjects = (term: string) =>
    this.projects.list({ search: term || null }).pipe(
      map(({ items }) =>
        items.map((p) => ({
          value: p.id,
          label: `${p.code} — ${p.name}`,
          disabled: !p.canAddContract,
          hint: p.canAddContract ? null : `المشروع ${p.statusName}`,
        })),
      ),
    );

  constructor() {
    const c = this.form.controls;
    c.projectId.valueChanges.pipe(takeUntilDestroyed()).subscribe((id) => {
      // بنود المشروع السابق من جدوله هو
      if (this.linkedIds().size)
        this.items.replace(c.items.controls.filter((g) => !g.value.boqItemId));
      this.loadProject(id);
    });
    if (this.id) this.load();
    else if (this.fromProject) c.projectId.setValue(this.fromProject);
    else if (!this.can().orgWide) this.loadTerms(null);
  }

  load() {
    trackRequest(this.service.get(this.id), this.loading, this.loadError, (contract) => {
      if (!contract.canEdit) {
        this.toast.info(`العقد ${contract.statusName}، فلا يُعدَّل.`);
        this.router.navigate(['/supervision/contracts', contract.id]);
        return;
      }
      this.fill(contract);
    });
  }

  lineTotal(row: ItemForm) {
    const { quantity, unitPrice } = row.value;
    return Math.round((quantity ?? 0) * (unitPrice ?? 0) * 100) / 100;
  }

  /** ما يزيد به البند مع العقود الأخرى على كمية الجدول؛ 0 = ضمنها */
  excess(row: ItemForm) {
    const limit = row.value.limit;
    return limit ? Math.max(0, (row.value.quantity ?? 0) + limit.others - limit.quantity) : 0;
  }

  shown(name: Exclude<keyof typeof this.form.controls, 'terms' | 'items'>) {
    const control = this.form.controls[name];
    return control.touched && control.invalid;
  }

  addPrivate() {
    this.items.append(itemForm());
  }

  addFromBoq(picked: SupervisionBoqItem[]) {
    this.picking.set(false);
    const saved = new Map(this.contract()?.items.map((i) => [i.boqItemId, i]));
    this.items.append(
      ...picked.map((i) => {
        // contractedQuantity يشمل ما حُفظ من هذا البند في هذا العقد
        const others = Math.max(0, i.contractedQuantity - (saved.get(i.id)?.quantity ?? 0));
        return itemForm(
          {
            id: saved.get(i.id)?.id ?? null,
            boqItemId: i.id,
            code: i.code,
            description: i.description,
            unit: i.unit,
            quantity: Math.max(0, Math.round((i.quantity - others) * 1000) / 1000),
            unitPrice: null,
          },
          { quantity: i.quantity, others },
        );
      }),
    );
  }

  save() {
    if (this.saving()) return;
    this.error.set('');
    const value = this.form.controls.value;
    if (this.followsItems()) value.setErrors(null);
    else if (value.value === null) value.setErrors({ required: true });
    const { items, ...rest } = this.form.controls;
    if (Object.values(rest).some((control) => control.invalid)) {
      formReady(this.form, this.host);
      return;
    }
    if (items.invalid) {
      const bad = this.items.openInvalid(() => formReady(this.form, this.host));
      this.error.set(`أكمل البند ${bad} قبل الحفظ`);
      return;
    }
    const call = this.id
      ? this.service.update(this.id, this.body())
      : this.service.create(this.body());
    trackRequest(call, this.saving, this.error, (saved) => {
      this.form.markAsPristine();
      this.toast.success(this.id ? 'حُفظ العقد' : 'أُنشئ العقد', 'save');
      this.router.navigate(['/supervision/contracts', saved.id]);
    });
  }

  private body(): SupervisionContractInput {
    const v = this.form.getRawValue();
    const text = (value: string) => value.trim() || null;
    return {
      projectId: v.projectId,
      contractorId: v.contractorId,
      number: text(v.number),
      title: v.title.trim(),
      scope: text(v.scope),
      currency: v.currency,
      usdToSypRate: v.usdToSypRate,
      value: this.followsItems() ? null : v.value,
      durationDays: v.durationDays!,
      terms: termsValue(this.form.controls.terms),
      paymentTerms: text(v.paymentTerms),
      items: v.items.map((i) => ({
        id: i.id,
        boqItemId: i.boqItemId,
        ...(i.boqItemId
          ? {}
          : { code: i.code.trim(), description: i.description.trim(), unit: i.unit.trim() }),
        quantity: i.quantity!,
        unitPrice: i.unitPrice!,
      })),
      rowVersion: this.contract()?.rowVersion ?? null,
    };
  }

  private fill(c: SupervisionContract) {
    this.contract.set(c);
    const { items, ...plain } = this.form.controls;
    plain.projectId.setValue(c.projectId, { emitEvent: false });
    this.form.patchValue(
      {
        contractorId: c.contractorId,
        number: c.number ?? '',
        title: c.title,
        scope: c.scope ?? '',
        currency: c.currency,
        usdToSypRate: c.usdToSypRate,
        followItems: c.itemsTotal === null || c.itemsTotal === c.value,
        value: c.value,
        durationDays: c.durationDays,
        paymentTerms: c.paymentTerms ?? '',
        terms: c.terms,
      },
      { emitEvent: true, onlySelf: false },
    );
    this.items.replace(
      c.items.map((i) =>
        itemForm(
          i,
          i.boqQuantity === null
            ? null
            : { quantity: i.boqQuantity, others: i.otherContractsQuantity ?? 0 },
        ),
      ),
    );
    items.markAsPristine();
    this.form.markAsPristine();
    this.readProject(c.projectId);
  }

  private loadProject(id: number) {
    this.project.set(null);
    if (!id) return;
    this.readProject(id, (p) => this.loadTerms(p.branchId));
  }

  private readProject(id: number, next?: (p: SupervisionProject) => void) {
    this.projects.get(id).subscribe({
      next: (p) => {
        this.project.set(p);
        next?.(p);
      },
      // بلا صلاحية المشاريع: يُحفظ العقد ببنود خاصة به وبشروط إعدادات فرعه
      error: () => next && this.loadTerms(null),
    });
  }

  /** شروط الفرع بداية لشروط العقد؛ ما عدّله المستخدم لا يُمحى */
  private loadTerms(branchId: number | null) {
    const terms = this.form.controls.terms;
    if (terms.dirty) return;
    this.settings.get(this.can().orgWide ? branchId : null).subscribe({
      next: (s) => {
        this.termsError.set('');
        if (!terms.dirty) terms.reset(s.terms);
      },
      error: () => this.termsError.set('تعذّرت قراءة شروط الفرع. اكتب شروط العقد هنا.'),
    });
  }
}
