import {
  Component,
  ElementRef,
  OnInit,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { debounceTime } from 'rxjs';
import { daysAr } from '@core/utils/arabic-count';
import { localDateInput } from '@core/utils/format';
import { maxDecimals } from '@core/utils/validators';
import { Alert } from '@shared/ui/alert';
import { DateInput } from '@shared/ui/date-input';
import { FormActions } from '@shared/ui/form-actions';
import { Modal } from '@shared/ui/modal';
import { SearchSelect, SelectOption } from '@shared/ui/search-select';
import { ToastService } from '@shared/ui/toast.service';
import { latestRequest, trackRequest } from '@shared/ui/track-request';
import { SupervisionChangesService } from '../../data-access/supervision-changes.service';
import { SupervisionLookupsService } from '../../data-access/supervision-lookups.service';
import {
  DocumentKind,
  SupervisionChangeForm,
  SupervisionChangeLine,
  SupervisionChangePreview,
  SupervisionContractChange,
  SupervisionContractChangeInput,
} from '../../data-access/supervision.models';
import { ContractPicker, ContractRef, contractLabel } from '../../utils/contract-picker';
import { formReady } from '../../utils/reveal-invalid';
import { AmountPipe, QuantityPipe } from '../../utils/supervision-format';
import { ChangeLimitBars } from './limit-bars';

/** أثر الأمر على المدة: لا يجتمع التمديد والأيام المبررة في أمر واحد */
type Effect = 'none' | 'extend' | 'justify';

const quantity = () => new FormControl<number | null>(null, [maxDecimals(3)]);
const text = (value = '') => new FormControl(value, { nonNullable: true });

/** بند جديد: من جدول الكميات، أو يُكتب باليد؛ سعره وتعليله إلزاميان */
const addedLine = (line: Partial<SupervisionChangeLine> = {}) =>
  new FormGroup({
    boqItemId: new FormControl<number | null>(line.boqItemId ?? null),
    code: text(line.code),
    description: text(line.description),
    unit: text(line.unit),
    quantityChange: new FormControl<number | null>(line.quantityChange ?? null, [
      Validators.required,
      Validators.min(0.001),
      maxDecimals(3),
    ]),
    unitPrice: new FormControl<number | null>(line.unitPrice ?? null, [
      Validators.required,
      Validators.min(0.01),
      maxDecimals(2),
    ]),
    priceReason: new FormControl(line.priceReason ?? '', {
      nonNullable: true,
      validators: [Validators.required, Validators.pattern(/\S/)],
    }),
  });

/**
 * أمر التغيير: يُكتب ما تغيّر، والقيمة والمدة بعده وما بلغه من الحد يحسبها الخادم أثناء الكتابة (Preview). تجاوز الحد
 * لا يمنع حفظ المسودة، ويمنع إرسالها بلا قرار استثنائي.
 */
@Component({
  selector: 'app-change-form-dialog',
  imports: [
    ReactiveFormsModule,
    Alert,
    DateInput,
    FormActions,
    Modal,
    SearchSelect,
    SelectOption,
    AmountPipe,
    QuantityPipe,
    ChangeLimitBars,
  ],
  templateUrl: './change-form-dialog.html',
  styleUrls: [
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/form-sections.scss',
    './change-form-dialog.scss',
  ],
})
export class ChangeFormDialog implements OnInit {
  private service = inject(SupervisionChangesService);
  private toast = inject(ToastService);
  private host = inject<ElementRef<HTMLElement>>(ElementRef);
  private loadLatest = latestRequest();
  private previewLatest = latestRequest();

  /** null = أمر جديد */
  change = input<SupervisionContractChange | null>(null);
  contract = input<ContractRef | null>(null);
  saved = output<SupervisionContractChange>();
  closed = output<void>();

  requesters = inject(SupervisionLookupsService).enum('changeRequester');
  contractLabel = contractLabel;
  daysAr = daysAr;
  today = localDateInput();
  contracts = new ContractPicker(
    () => null,
    () => DocumentKind.ContractChange,
  );
  data = signal<SupervisionChangeForm | null>(null);
  loading = signal(false);
  loadError = signal('');
  preview = signal<SupervisionChangePreview | null>(null);
  previewing = signal(false);
  previewError = signal('');
  saving = signal(false);
  error = signal('');
  find = signal('');

  form = new FormGroup({
    contractId: new FormControl(0, { nonNullable: true, validators: Validators.min(1) }),
    documentDate: new FormControl('', { nonNullable: true, validators: Validators.required }),
    paperNumber: text(),
    requestedBy: new FormControl(0, { nonNullable: true, validators: Validators.min(1) }),
    reason: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.pattern(/\S/)],
    }),
    effect: new FormControl<Effect>('none', { nonNullable: true }),
    days: new FormControl<number | null>(null, [maxDecimals(0)]),
    valueChange: new FormControl<number | null>(null, [maxDecimals(2)]),
    items: new FormArray<FormControl<number | null>>([]),
    added: new FormArray<ReturnType<typeof addedLine>>([]),
    exceptionalDecision: text(),
    exceptionalReason: text(),
    summary: text(),
  });
  private value = toSignal(this.form.valueChanges);

  /** بنود العقد بخاناتها، مصفّاة بالبحث */
  rows = computed(() => {
    const term = this.find().trim().toLowerCase();
    return (this.data()?.items ?? [])
      .map((item, index) => ({ item, index }))
      .filter(
        ({ item }) => !term || `${item.code} ${item.description}`.toLowerCase().includes(term),
      );
  });
  /** بنود الجدول التي لم تُضف بعد */
  boqChoices = computed(() => {
    this.value();
    const used = new Set(this.form.controls.added.controls.map((g) => g.controls.boqItemId.value));
    return (this.data()?.boqItems ?? []).filter((b) => !used.has(b.id));
  });
  /** تظهر خانتا القرار حين يتجاوز الحد، أو وقد كُتبتا */
  exceptional = computed(() => {
    this.value();
    const v = this.form.getRawValue();
    return !!this.preview()?.limit.isOver || !!(v.exceptionalDecision || v.exceptionalReason);
  });

  constructor() {
    this.form.controls.contractId.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe((id) => this.load(id));
    this.form.valueChanges
      .pipe(debounceTime(500), takeUntilDestroyed())
      .subscribe(() => this.calculate());
  }

  ngOnInit() {
    const c = this.change();
    const d = c?.document;
    const justified = !!c?.justifiedDays;
    this.form.patchValue(
      {
        documentDate: d?.documentDate.slice(0, 10) ?? this.today,
        paperNumber: d?.paperNumber ?? '',
        requestedBy: c?.requestedBy ?? 0,
        reason: c?.reason ?? '',
        effect: justified ? 'justify' : c?.extensionDays ? 'extend' : 'none',
        days: (justified ? c?.justifiedDays : c?.extensionDays) || null,
        exceptionalDecision: c?.exceptionalDecision ?? '',
        exceptionalReason: c?.exceptionalReason ?? '',
        summary: d?.summary ?? '',
      },
      { emitEvent: false },
    );
    this.form.controls.contractId.setValue(d?.contract?.id ?? this.contract()?.id ?? 0);
  }

  retry() {
    this.load(this.form.controls.contractId.value);
  }

  addBoq(id: number) {
    const item = this.data()?.boqItems.find((b) => b.id === id);
    if (!item) return;
    this.form.controls.added.push(
      addedLine({
        boqItemId: item.id,
        code: item.code,
        description: item.description,
        unit: item.unit,
      }),
    );
  }

  addManual() {
    this.form.controls.added.push(addedLine());
  }

  removeAdded(index: number) {
    this.form.controls.added.removeAt(index);
  }

  shown(name: 'contractId' | 'documentDate' | 'requestedBy' | 'reason') {
    const control = this.form.controls[name];
    return control.touched && control.invalid;
  }

  save() {
    if (this.saving() || !this.data() || !formReady(this.form, this.host)) return;
    const c = this.change();
    const body = this.body();
    const call = c ? this.service.update(c.document.id, body) : this.service.create(body);
    trackRequest(call, this.saving, this.error, (saved) => {
      this.toast.success(c ? 'حُفظ التعديل' : `أُضيف أمر التغيير ${saved.document.number}`, 'save');
      this.saved.emit(saved);
    });
  }

  private load(contractId: number) {
    this.data.set(null);
    this.preview.set(null);
    this.form.controls.items.clear({ emitEvent: false });
    this.form.controls.added.clear({ emitEvent: false });
    if (!contractId) return;
    this.loadLatest(this.service.form(contractId), this.loading, this.loadError, (data) =>
      this.fill(data),
    );
  }

  /** خانة لكل بند في العقد، وقيم الأمر المعدَّل في مواضعها */
  private fill(data: SupervisionChangeForm) {
    const c = this.change();
    const lines = c && c.document.contract?.id === data.contractId ? c.lines : [];
    const { items, added, effect, valueChange } = this.form.controls;
    for (const item of data.items) {
      const line = lines.find((l) => !l.isNew && l.contractItemId === item.id);
      const control = quantity();
      control.setValue(line?.quantityChange ?? null);
      items.push(control, { emitEvent: false });
    }
    for (const line of lines.filter((l) => l.isNew))
      added.push(addedLine(line), { emitEvent: false });
    if (data.onlyJustifiedDays) effect.setValue('justify', { emitEvent: false });
    if (data.isLumpSum && lines.length === 0 && c) valueChange.setValue(c.valueChange || null);
    this.data.set(data);
    this.form.updateValueAndValidity();
  }

  private body(): SupervisionContractChangeInput {
    const v = this.form.getRawValue();
    const data = this.data()!;
    const noItems = data.isLumpSum || data.onlyJustifiedDays;
    const trimmed = (value: string) => value.trim() || null;
    return {
      contractId: v.contractId,
      paperNumber: trimmed(v.paperNumber),
      documentDate: v.documentDate,
      summary: trimmed(v.summary),
      requestedBy: v.requestedBy,
      reason: v.reason.trim(),
      lines: noItems
        ? []
        : [
            ...data.items.flatMap((item, i) =>
              v.items[i] ? [{ contractItemId: item.id, quantityChange: v.items[i]! }] : [],
            ),
            ...v.added.map((a) => ({
              boqItemId: a.boqItemId,
              code: a.boqItemId ? null : trimmed(a.code),
              description: a.boqItemId ? null : trimmed(a.description),
              unit: a.boqItemId ? null : trimmed(a.unit),
              unitPrice: a.unitPrice,
              priceReason: trimmed(a.priceReason),
              quantityChange: a.quantityChange ?? 0,
            })),
          ],
      valueChange: data.isLumpSum && !data.onlyJustifiedDays ? v.valueChange : null,
      extensionDays: v.effect === 'extend' ? (v.days ?? 0) : 0,
      justifiedDays: v.effect === 'justify' ? (v.days ?? 0) : 0,
      exceptionalDecision: trimmed(v.exceptionalDecision),
      exceptionalReason: trimmed(v.exceptionalReason),
      rowVersion: this.change()?.document.rowVersion ?? null,
    };
  }

  /** بلا أثر مكتوب لا معاينة: الخادم يرفضه */
  private asked = '';
  private calculate() {
    if (!this.data()) return;
    const body = this.body();
    const complete = body.lines.every(
      (l) => 'contractItemId' in l || (l.quantityChange > 0 && !!l.unitPrice),
    );
    const any = body.lines.length || body.valueChange || body.extensionDays || body.justifiedDays;
    if (!complete || !any) {
      this.asked = '';
      this.preview.set(null);
      this.previewError.set('');
      return;
    }
    const key = JSON.stringify(body);
    if (key === this.asked) return;
    this.asked = key;
    this.previewLatest(this.service.preview(body), this.previewing, this.previewError, (result) =>
      this.preview.set(result),
    );
  }
}
