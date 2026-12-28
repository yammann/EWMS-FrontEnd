import {
  Component,
  ElementRef,
  OnInit,
  booleanAttribute,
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
import { SupervisionContractorsService } from '../../data-access/supervision-contractors.service';
import { ContractorStatus, SupervisionContractor } from '../../data-access/supervision.models';
import { formReady } from '../../utils/reveal-invalid';

const CHOICES = [
  { value: ContractorStatus.Suspended, label: 'إيقاف مؤقت' },
  { value: ContractorStatus.Banned, label: 'حرمان من التعاقد' },
];

/**
 * إيقاف مقاول أو حرمانه من التعاقد (بسبب وقرار ومدة)، أو إعادة تفعيله.
 * يمنع العقود الجديدة في كل الأفرع، ولا يمسّ عقوده القائمة.
 */
@Component({
  selector: 'app-contractor-status-dialog',
  imports: [ReactiveFormsModule, Alert, DateInput, FormActions, Modal],
  styleUrls: [
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/form-sections.scss',
  ],
  template: `
    <app-modal [heading]="activating() ? 'إعادة التفعيل' : 'إيقاف أو حرمان'" [subheading]="contractor().name" [busy]="saving()" (closed)="closed.emit()">
      <form [formGroup]="form" (ngSubmit)="save()">
        <div class="modal-body form-stack">
          <app-alert [message]="error()" />
          @if (activating()) {
            <p class="hint">يعود مؤهلاً للعقود الجديدة في كل الأفرع، ويُمسح سبب إيقافه ومدته من سجله الحالي ويبقيان في سجل النشاط.</p>
            <label class="form-field"><span class="form-label">السبب <small class="hint">(اختياري)</small></span><textarea rows="3" formControlName="reason" maxlength="500"></textarea></label>
          } @else {
            <p class="hint">لا يُختار لعقد جديد في أي فرع. عقوده القائمة لا تتأثر.</p>
            <div class="checks" role="radiogroup" aria-label="القرار">
              @for (c of choices; track c.value) {
                <label class="check"><input type="radio" formControlName="status" [value]="c.value"> {{ c.label }}</label>
              }
            </div>
            <label class="form-field"><span class="form-label">السبب</span>
              <textarea rows="3" formControlName="reason" maxlength="500"></textarea>
              @if (form.controls.reason.touched && form.controls.reason.invalid) { <small class="form-error">اكتب سبب الإيقاف أو الحرمان</small> }</label>
            <div class="form-grid-2">
              <label class="form-field"><span class="form-label">رقم القرار</span><input autocomplete="off" formControlName="decisionNumber" maxlength="50" dir="auto"></label>
              <label class="form-field"><span class="form-label">تاريخ القرار</span><app-date-input formControlName="decisionDate" /></label>
              <label class="form-field full"><span class="form-label">آخر يوم في المدة</span>
                <app-date-input formControlName="until" [min]="today" />
                <small class="hint">اتركه فارغاً إن كانت حتى إشعار آخر. بعد هذا اليوم يعود مؤهلاً تلقائياً.</small></label>
            </div>
          }
        </div>
        <app-form-actions [action]="activating() ? 'reactivate' : 'save'" [busy]="saving()" [label]="activating() ? 'إعادة التفعيل' : 'حفظ القرار'" (dismissed)="closed.emit()" />
      </form>
    </app-modal>`,
})
export class ContractorStatusDialog implements OnInit {
  private service = inject(SupervisionContractorsService);
  private toast = inject(ToastService);
  private host = inject<ElementRef<HTMLElement>>(ElementRef);

  contractor = input.required<SupervisionContractor>();
  /** true = إعادة تفعيل؛ false = إيقاف أو حرمان (أو تعديل القائم منهما) */
  activating = input(false, { transform: booleanAttribute });
  saved = output<SupervisionContractor>();
  closed = output<void>();

  choices = CHOICES;
  today = localDateInput();
  saving = signal(false);
  error = signal('');
  private editing = computed(() => this.contractor().status !== ContractorStatus.Active);

  form = inject(FormBuilder).nonNullable.group({
    status: [ContractorStatus.Suspended as number],
    reason: [''],
    decisionNumber: [''],
    decisionDate: [''],
    until: [''],
  });

  ngOnInit() {
    if (this.activating()) return;
    this.form.controls.reason.setValidators([Validators.required, Validators.pattern(/\S/)]);
    if (this.editing()) {
      const c = this.contractor();
      this.form.reset({
        status: c.status,
        reason: c.statusReason ?? '',
        decisionNumber: c.statusDecisionNumber ?? '',
        decisionDate: c.statusDecisionDate?.slice(0, 10) ?? '',
        until: c.statusUntil?.slice(0, 10) ?? '',
      });
    }
  }

  save() {
    if (this.saving() || !formReady(this.form, this.host)) return;
    const v = this.form.getRawValue();
    const c = this.contractor();
    const body = this.activating()
      ? { status: ContractorStatus.Active, reason: v.reason.trim() || null }
      : {
          status: v.status,
          reason: v.reason.trim(),
          decisionNumber: v.decisionNumber.trim() || null,
          decisionDate: v.decisionDate || null,
          until: v.until || null,
        };
    trackRequest(
      this.service.changeStatus(c.id, { ...body, rowVersion: c.rowVersion }),
      this.saving,
      this.error,
      (saved) => {
        this.toast.success(this.activating() ? 'أُعيد تفعيله' : 'حُفظ القرار', 'save');
        this.saved.emit(saved);
      },
    );
  }
}
