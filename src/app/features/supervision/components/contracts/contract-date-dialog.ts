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
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { localDateInput } from '@core/utils/format';
import { Alert } from '@shared/ui/alert';
import { DateInput } from '@shared/ui/date-input';
import { FormActions } from '@shared/ui/form-actions';
import { Modal } from '@shared/ui/modal';
import { ToastService } from '@shared/ui/toast.service';
import { trackRequest } from '@shared/ui/track-request';
import { SupervisionContractsService } from '../../data-access/supervision-contracts.service';
import {
  Currency,
  SupervisionContract,
  SupervisionContractChecklist,
} from '../../data-access/supervision.models';
import { unpricedItems } from '../../utils/project-next-step';
import { formReady } from '../../utils/reveal-invalid';

/** تسجيل توقيع العقد الورقي (رقمه وتاريخه) أو تصديقه (تاريخه) */
@Component({
  selector: 'app-contract-date-dialog',
  imports: [ReactiveFormsModule, Alert, DateInput, FormActions, Modal],
  styleUrls: [
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/form-sections.scss',
  ],
  styles: `ul { margin: 4px 0 0; padding-inline-start: 20px; }`,
  template: `
    <app-modal [heading]="signing() ? 'تسجيل التوقيع' : 'تسجيل التصديق'" [subheading]="contract().title" [busy]="saving()" (closed)="closed.emit()">
      <form [formGroup]="form" (ngSubmit)="save()">
        <div class="modal-body form-stack">
          <app-alert [message]="error()" />
          <p class="hint">{{ signing() ? 'بعد التسجيل تُقفل بيانات العقد وبنوده، وينتظر التصديق. لتعديله لاحقاً يُعاد إلى الإعداد بسبب.' : 'بعد التصديق ينتظر العقد أمر المباشرة، ومنه تبدأ مدته.' }}</p>
          @if (signing() && gaps().length) {
            <div class="alert alert-warning" role="status"><strong>راجع قبل التوقيع:</strong>
              <ul>@for (g of gaps(); track g) { <li>{{ g }}</li> }</ul></div>
          }
          @if (signing()) {
            <label class="form-field"><span class="form-label">رقم العقد</span>
              <input autocomplete="off" formControlName="number" maxlength="50" dir="auto">
              @if (form.controls.number.touched && form.controls.number.invalid) { <small class="form-error">اكتب رقم العقد الرسمي</small> }</label>
          }
          <label class="form-field"><span class="form-label">{{ signing() ? 'تاريخ التوقيع' : 'تاريخ التصديق' }}</span>
            <app-date-input formControlName="date" [min]="earliest()" [max]="today" />
            @if (form.controls.date.touched && form.controls.date.invalid) { <small class="form-error">أدخل التاريخ</small> }</label>
        </div>
        <app-form-actions [busy]="saving()" [label]="signing() ? 'تسجيل التوقيع' : 'تسجيل التصديق'" (dismissed)="closed.emit()" />
      </form>
    </app-modal>`,
})
export class ContractDateDialog implements OnInit {
  private service = inject(SupervisionContractsService);
  private toast = inject(ToastService);
  private host = inject<ElementRef<HTMLElement>>(ElementRef);

  contract = input.required<SupervisionContract>();
  step = input.required<'sign' | 'certify'>();
  saved = output<SupervisionContract>();
  closed = output<void>();

  signing = computed(() => this.step() === 'sign');
  /** التصديق لا يسبق التوقيع */
  earliest = computed(() =>
    this.signing() ? '' : (this.contract().contractDate?.slice(0, 10) ?? ''),
  );
  today = localDateInput();
  private checklist = signal<SupervisionContractChecklist | null>(null);
  /** نقص لا يمنع التوقيع، ولا يُصحَّح بعده إلا بإعادة العقد إلى الإعداد */
  gaps = computed(() => {
    const contract = this.contract();
    const unpriced = unpricedItems(contract);
    const missing = this.checklist()?.missing;
    return [
      unpriced ? `بنود بسعر صفر: ${unpriced}.` : '',
      contract.currency === Currency.Usd && !contract.usdToSypRate
        ? 'العقد بالدولار بلا سعر صرف.'
        : '',
      missing
        ? `بطاقة التحقق: ${missing} من ${this.checklist()!.items.length} غير متوفر أو لم يُفحص.`
        : '',
    ].filter(Boolean);
  });
  saving = signal(false);
  error = signal('');
  form = inject(FormBuilder).nonNullable.group({
    number: [''],
    date: ['', Validators.required],
  });

  ngOnInit() {
    if (!this.signing()) return;
    this.form.controls.number.setValidators([Validators.required, Validators.pattern(/\S/)]);
    this.form.controls.number.reset(this.contract().number ?? '');
    // عون لا شرط: إن لم تصل البطاقة يُسجَّل التوقيع بلا تنبيهها
    this.service.checklist(this.contract().id).subscribe({
      next: (card) => this.checklist.set(card),
      error: () => undefined,
    });
  }

  save() {
    if (this.saving() || !formReady(this.form, this.host)) return;
    const { number, date } = this.form.getRawValue();
    const { id, rowVersion } = this.contract();
    const call = this.signing()
      ? this.service.sign(id, { number: number.trim(), contractDate: date, rowVersion })
      : this.service.certify(id, { certifiedDate: date, rowVersion });
    trackRequest(call, this.saving, this.error, (saved) => {
      this.toast.success(this.signing() ? 'سُجّل توقيع العقد' : 'سُجّل تصديق العقد', 'save');
      this.saved.emit(saved);
    });
  }
}
