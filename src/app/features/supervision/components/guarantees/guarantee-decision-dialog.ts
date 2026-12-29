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
import { GuaranteeStatus, SupervisionGuarantee } from '../../data-access/supervision.models';
import { formReady } from '../../utils/reveal-invalid';
import { AmountPipe } from '../../utils/supervision-format';

const TEXTS: Record<number, { heading: string; done: string; hint: string }> = {
  [GuaranteeStatus.Released]: {
    heading: 'الإفراج عن التأمين',
    done: 'أُفرج عن التأمين',
    hint: 'يُعاد التأمين إلى المقاول، ولا يُحسب بعدها من المحجوز.',
  },
  [GuaranteeStatus.Forfeited]: {
    heading: 'مصادرة التأمين',
    done: 'صودر التأمين',
    hint: 'يُصادر المبلغ لصالح الجهة المالكة.',
  },
  [GuaranteeStatus.Held]: {
    heading: 'التراجع عن القرار',
    done: 'عاد التأمين محجوزاً',
    hint: 'يعود التأمين محجوزاً، ويبقى القرار السابق في سجل النشاط.',
  },
};

/** الإفراج عن تأمين أو مصادرته بتاريخه، أو التراجع عن القرار بسبب */
@Component({
  selector: 'app-guarantee-decision-dialog',
  imports: [ReactiveFormsModule, Alert, DateInput, FormActions, Modal, AmountPipe],
  styleUrls: [
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/form-sections.scss',
  ],
  template: `
    @let g = guarantee();
    <app-modal [heading]="texts().heading" [subheading]="g.contractTitle ?? g.contractorName" [busy]="saving()" (closed)="closed.emit()">
      <form [formGroup]="form" (ngSubmit)="save()">
        <div class="modal-body form-stack">
          <app-alert [message]="error()" />
          <p class="context"><strong>{{ g.kindName }}، {{ g.formName }}</strong><br>{{ g.amount | amount:g.currency }}@if (g.bankName) {<span>، {{ g.bankName }}</span>}. {{ texts().hint }}</p>
          @if (dated()) {
            <label class="form-field"><span class="form-label">تاريخ القرار</span>
              <app-date-input formControlName="date" [min]="g.issueDate.slice(0, 10)" [max]="today" />
              @if (form.controls.date.touched && form.controls.date.invalid) { <small class="form-error">أدخل تاريخ القرار</small> }</label>
          }
          <label class="form-field"><span class="form-label">السبب @if (!needsReason()) { <small class="hint">(اختياري)</small> }</span>
            <textarea rows="3" formControlName="reason" maxlength="500"></textarea>
            @if (form.controls.reason.touched && form.controls.reason.invalid) { <small class="form-error">اكتب السبب</small> }
            @else if (status() === released && g.releaseNeedsReason) { <small class="hint">{{ g.bidId ? 'العرض ما زال في العملية، فالإفراج عن تأمينه يحتاج سبباً.' : 'العقد لم يُستلم نهائياً، فالإفراج عن تأمينه النهائي يحتاج سبباً.' }}</small> }</label>
        </div>
        <app-form-actions [busy]="saving()" [label]="texts().heading" (dismissed)="closed.emit()" />
      </form>
    </app-modal>`,
})
export class GuaranteeDecisionDialog implements OnInit {
  private service = inject(SupervisionContractsService);
  private toast = inject(ToastService);
  private host = inject<ElementRef<HTMLElement>>(ElementRef);

  guarantee = input.required<SupervisionGuarantee>();
  /** 2 إفراج، 3 مصادرة، 1 تراجع */
  status = input.required<number>();
  saved = output<SupervisionGuarantee>();
  closed = output<void>();

  released = GuaranteeStatus.Released;
  texts = computed(() => TEXTS[this.status()]!);
  dated = computed(() => this.status() !== GuaranteeStatus.Held);
  needsReason = computed(
    () => this.status() !== GuaranteeStatus.Released || this.guarantee().releaseNeedsReason,
  );
  today = localDateInput();
  saving = signal(false);
  error = signal('');
  form = inject(FormBuilder).nonNullable.group({ date: [''], reason: [''] });

  ngOnInit() {
    const { date, reason } = this.form.controls;
    if (this.dated()) date.setValidators(Validators.required);
    if (this.needsReason()) reason.setValidators([Validators.required, Validators.pattern(/\S/)]);
    date.updateValueAndValidity();
    reason.updateValueAndValidity();
  }

  save() {
    if (this.saving() || !formReady(this.form, this.host)) return;
    const { date, reason } = this.form.getRawValue();
    const g = this.guarantee();
    const body = {
      status: this.status(),
      date: this.dated() ? date : null,
      reason: reason.trim() || null,
      rowVersion: g.rowVersion,
    };
    trackRequest(this.service.decideGuarantee(g.id, body), this.saving, this.error, (saved) => {
      this.toast.success(this.texts().done, 'save');
      this.saved.emit(saved);
    });
  }
}
