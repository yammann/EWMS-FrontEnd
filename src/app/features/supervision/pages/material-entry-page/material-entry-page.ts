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
import { ToastService } from '@shared/ui/toast.service';
import { trackRequest } from '@shared/ui/track-request';
import { SupervisionReportsService } from '../../data-access/supervision-reports.service';
import {
  SupervisionMaterialLine,
  SupervisionMaterialReport,
} from '../../data-access/supervision.models';
import { PagedRows } from '../../utils/paged-rows';
import { materialInput } from '../../utils/report-inputs';
import { formReady } from '../../utils/reveal-invalid';
import { AmountPipe, QuantityPipe } from '../../utils/supervision-format';

const MAX_QUANTITY = 999_999_999;
const MAX_PRICE = 999_999_999_999;

const lineForm = (line?: SupervisionMaterialLine) => {
  const text = (value: string | null | undefined, required = false) =>
    new FormControl(value ?? '', {
      nonNullable: true,
      validators: required ? [Validators.required, Validators.pattern(/\S/)] : [],
    });
  const number = (value: number | null | undefined, max: number, decimals: number) =>
    new FormControl<number | null>(value ?? null, [
      Validators.min(0),
      Validators.max(max),
      maxDecimals(decimals),
    ]);
  return new FormGroup({
    materialCode: text(line?.materialCode),
    material: text(line?.material, true),
    unit: text(line?.unit, true),
    withdrawnQuantity: number(line?.withdrawnQuantity, MAX_QUANTITY, 3),
    executedQuantity: number(line?.executedQuantity, MAX_QUANTITY, 3),
    returnedQuantity: number(line?.returnedQuantity, MAX_QUANTITY, 3),
    unitPrice: number(line?.unitPrice, MAX_PRICE, 2),
    proposedAction: text(line?.proposedAction),
  });
};
type LineForm = ReturnType<typeof lineForm>;

/** شبكة مواد التقرير: المسحوب والمنفذ والمعاد من كل مادة، والفرق وقيمته أثناء الكتابة (الخادم يحسبهما عند الحفظ) */
@Component({
  selector: 'app-material-entry-page',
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
    AmountPipe,
    QuantityPipe,
  ],
  templateUrl: './material-entry-page.html',
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/form-sections.scss',
    '../../styles/supervision.scss',
  ],
  styles: [
    `
    form { display: grid; gap: 16px; }
    .row { grid-template-columns: minmax(0, .9fr) minmax(0, 2.2fr) minmax(0, .8fr) repeat(4, minmax(0, 1fr)) auto; }
    .row .action { grid-column: span 5; }
    .difference { grid-column: span 3; align-self: end; margin: 0; padding-bottom: 10px; font-variant-numeric: tabular-nums; }
    .row .form-error { grid-column: 1 / -1; }
    @media (max-width: 1000px) { .row { grid-template-columns: repeat(3, minmax(0, 1fr)); } .row .wide, .row .action, .difference { grid-column: 1 / -1; } }
    @media (max-width: 560px) { .row { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
  `,
  ],
})
export class MaterialEntryPage {
  private service = inject(SupervisionReportsService);
  private router = inject(Router);
  private toast = inject(ToastService);
  private host = inject<ElementRef<HTMLElement>>(ElementRef);

  id = Number(inject(ActivatedRoute).snapshot.paramMap.get('id'));
  report = signal<SupervisionMaterialReport | null>(null);
  loading = signal(false);
  loadError = signal('');
  saving = signal(false);
  error = signal('');
  form = new FormGroup({ lines: new FormArray<LineForm>([]) });
  lines = new PagedRows(this.form.controls.lines);
  total = computed(() => this.lines.all().reduce((sum, row) => sum + (this.value(row) ?? 0), 0));

  constructor() {
    this.load();
  }

  load() {
    trackRequest(this.service.material(this.id), this.loading, this.loadError, (report) => {
      if (!report.document.canEdit) {
        this.toast.info(`التقرير ${report.document.statusName}، فلا تُعدَّل مواده.`);
        this.router.navigate(['/supervision/materials', this.id]);
        return;
      }
      this.report.set(report);
      this.lines.replace(report.lines.length ? report.lines.map(lineForm) : [lineForm()]);
      this.form.markAsPristine();
    });
  }

  add() {
    this.lines.append(lineForm());
  }

  /** المسحوبة − المنفذة − المعادة */
  difference(row: LineForm) {
    const v = row.getRawValue();
    const left = (v.withdrawnQuantity ?? 0) - (v.executedQuantity ?? 0) - (v.returnedQuantity ?? 0);
    return Math.round(left * 1000) / 1000;
  }

  value(row: LineForm) {
    const price = row.controls.unitPrice.value;
    return price === null ? null : Math.round(this.difference(row) * price * 100) / 100;
  }

  save() {
    if (this.saving()) return;
    this.error.set('');
    if (this.form.invalid) {
      const bad = this.lines.openInvalid(() => formReady(this.form, this.host));
      this.error.set(`أكمل المادة ${bad} قبل الحفظ`);
      return;
    }
    const lines = this.form.controls.lines.getRawValue().map((v) => ({
      materialCode: v.materialCode.trim() || null,
      material: v.material.trim(),
      unit: v.unit.trim(),
      withdrawnQuantity: v.withdrawnQuantity ?? 0,
      executedQuantity: v.executedQuantity ?? 0,
      returnedQuantity: v.returnedQuantity ?? 0,
      unitPrice: v.unitPrice,
      proposedAction: v.proposedAction.trim() || null,
    }));
    trackRequest(
      this.service.updateMaterial(this.id, materialInput(this.report()!, lines)),
      this.saving,
      this.error,
      () => {
        this.form.markAsPristine();
        this.toast.success('حُفظت المواد', 'save');
        this.router.navigate(['/supervision/materials', this.id]);
      },
    );
  }
}
