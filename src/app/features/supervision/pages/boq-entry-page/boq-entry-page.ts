import { Component, ElementRef, computed, inject, signal } from '@angular/core';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { maxDecimals } from '@core/utils/validators';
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
import { SupervisionBoqsService } from '../../data-access/supervision-boqs.service';
import { SupervisionLookupsService } from '../../data-access/supervision-lookups.service';
import { Currency, SupervisionBoqItem } from '../../data-access/supervision.models';
import { PagedRows } from '../../utils/paged-rows';
import { formReady } from '../../utils/reveal-invalid';
import { AmountPipe } from '../../utils/supervision-format';

const MAX_QUANTITY = 999_999_999;
const MAX_PRICE = 999_999_999_999;

const text = (value: string, max: number, required = true) =>
  new FormControl(value, {
    nonNullable: true,
    validators: [
      Validators.maxLength(max),
      ...(required ? [Validators.required, Validators.pattern(/\S/)] : []),
    ],
  });

const itemForm = (i?: SupervisionBoqItem) =>
  new FormGroup({
    code: text(i?.code ?? '', 50),
    section: text(i?.section ?? '', 150, false),
    description: text(i?.description ?? '', 2000),
    unit: text(i?.unit ?? '', 30),
    quantity: new FormControl<number | null>(i?.quantity ?? null, [
      Validators.required,
      Validators.min(0),
      Validators.max(MAX_QUANTITY),
      maxDecimals(3),
    ]),
    estimatedUnitPrice: new FormControl<number | null>(i?.estimatedUnitPrice ?? null, [
      Validators.min(0),
      Validators.max(MAX_PRICE),
      maxDecimals(2),
    ]),
  });

/** إدخال جدول كميات يدوياً، فارغاً أو من بنود نسخة (?from=). الحفظ ينشئ نسخة جديدة تصير المعمول بها. */
@Component({
  selector: 'app-boq-entry-page',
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
  ],
  templateUrl: './boq-entry-page.html',
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/form-sections.scss',
  ],
  styles: [
    `
    form { display: grid; gap: 16px; }
    .head { display: flex; flex-wrap: wrap; align-items: end; justify-content: space-between; gap: 12px; }
    .head .form-field { min-width: 220px; }
    .row { grid-template-columns: minmax(0, 1fr) minmax(0, 1.3fr) minmax(0, 3fr) minmax(0, .8fr) minmax(0, 1fr) minmax(0, 1fr) auto; }
    .row textarea { min-height: 42px; resize: vertical; }
    @media (max-width: 1000px) { .row { grid-template-columns: repeat(2, minmax(0, 1fr)); } .row .wide { grid-column: 1 / -1; } }
  `,
  ],
})
export class BoqEntryPage {
  private service = inject(SupervisionBoqsService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private toast = inject(ToastService);
  private host = inject<ElementRef<HTMLElement>>(ElementRef);

  projectId = Number(this.route.snapshot.paramMap.get('id'));
  currencies = inject(SupervisionLookupsService).enum('currency');

  form = new FormGroup({
    currency: new FormControl<number>(Currency.Usd, { nonNullable: true }),
    items: new FormArray([itemForm()]),
  });
  loading = signal(false);
  loadError = signal('');
  saving = signal(false);
  error = signal('');
  items = new PagedRows(this.form.controls.items);
  total = computed(() =>
    this.items
      .all()
      .reduce((sum, g) => sum + (g.value.quantity ?? 0) * (g.value.estimatedUnitPrice ?? 0), 0),
  );

  constructor() {
    this.copy();
  }

  /** بنود النسخة التي يُبدأ منها */
  copy() {
    const from = Number(this.route.snapshot.queryParamMap.get('from'));
    if (!from) return;
    trackRequest(this.service.get(from), this.loading, this.loadError, (boq) => {
      this.form.controls.currency.setValue(boq.currency);
      this.items.replace(boq.items.map((i) => itemForm(i)));
    });
  }

  add() {
    this.items.append(itemForm());
  }

  save() {
    if (this.saving()) return;
    if (!this.items.count()) {
      this.error.set('أضف بنداً واحداً على الأقل');
      return;
    }
    const bad = this.items.openInvalid(() => formReady(this.form, this.host));
    if (bad) {
      this.error.set(`أكمل البند ${bad} قبل الحفظ`);
      return;
    }
    const v = this.form.getRawValue();
    const body = {
      currency: v.currency,
      items: v.items.map((i) => ({
        code: i.code.trim(),
        section: i.section.trim() || null,
        description: i.description.trim(),
        unit: i.unit.trim(),
        quantity: i.quantity!,
        estimatedUnitPrice: i.estimatedUnitPrice,
      })),
    };
    trackRequest(this.service.create(this.projectId, body), this.saving, this.error, (boq) => {
      this.form.markAsPristine();
      this.toast.success(`حُفظت النسخة ${boq.versionNumber}`, 'save');
      this.router.navigate(['/supervision/projects', this.projectId], {
        queryParams: { tab: 'boq' },
      });
    });
  }
}
