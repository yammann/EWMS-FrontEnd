import { DatePipe } from '@angular/common';
import { Component, ElementRef, inject, input, output, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Alert } from '@shared/ui/alert';
import { DateInput } from '@shared/ui/date-input';
import { FormActions } from '@shared/ui/form-actions';
import { Modal } from '@shared/ui/modal';
import { ToastService } from '@shared/ui/toast.service';
import { trackRequest } from '@shared/ui/track-request';
import { SupervisionTendersService } from '../../data-access/supervision-tenders.service';
import { SupervisionTender } from '../../data-access/supervision.models';
import { formReady } from '../../utils/reveal-invalid';

/** تمديد نهاية التقديم بسبب، ما دام الاستلام مفتوحاً ولو انتهت مدته */
@Component({
  selector: 'app-tender-extend-dialog',
  imports: [DatePipe, ReactiveFormsModule, Alert, DateInput, FormActions, Modal],
  styleUrls: [
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/form-sections.scss',
  ],
  template: `
    @let c = form.controls;
    <app-modal heading="تمديد التقديم" [subheading]="tender().title" [busy]="saving()" (closed)="closed.emit()">
      <form [formGroup]="form" (ngSubmit)="save()">
        <div class="modal-body form-stack">
          <app-alert [message]="error()" />
          <p class="context">نهاية التقديم الآن <strong>{{ tender().closesAt | date:'yyyy/MM/dd HH:mm' }}</strong></p>
          <label class="form-field"><span class="form-label">النهاية الجديدة</span>
            <app-date-input type="datetime-local" formControlName="closesAt" [min]="tender().closesAt?.slice(0, 16)" />
            @if (c.closesAt.touched && c.closesAt.invalid) { <small class="form-error">أدخل التاريخ والساعة</small> }
            @else if (early()) { <small class="form-error">بعد النهاية الحالية</small> }</label>
          <label class="form-field"><span class="form-label">سبب التمديد</span>
            <textarea rows="3" formControlName="reason" maxlength="1000"></textarea>
            @if (c.reason.touched && c.reason.invalid) { <small class="form-error">اكتب سبب التمديد</small> }</label>
        </div>
        <app-form-actions [busy]="saving()" label="تمديد التقديم" (dismissed)="closed.emit()" />
      </form>
    </app-modal>`,
})
export class TenderExtendDialog {
  private service = inject(SupervisionTendersService);
  private toast = inject(ToastService);
  private host = inject<ElementRef<HTMLElement>>(ElementRef);

  tender = input.required<SupervisionTender>();
  saved = output<SupervisionTender>();
  closed = output<void>();

  saving = signal(false);
  error = signal('');
  early = signal(false);
  form = inject(FormBuilder).nonNullable.group({
    closesAt: ['', Validators.required],
    reason: ['', [Validators.required, Validators.pattern(/\S/)]],
  });

  save() {
    if (this.saving() || !formReady(this.form, this.host)) return;
    const { closesAt, reason } = this.form.getRawValue();
    const { id, rowVersion, closesAt: current } = this.tender();
    this.early.set(closesAt <= (current ?? '').slice(0, 16));
    if (this.early()) return;
    const call = this.service.extend(id, { closesAt, reason: reason.trim(), rowVersion });
    trackRequest(call, this.saving, this.error, (saved) => {
      this.toast.success('مُدّد التقديم', 'save');
      this.saved.emit(saved);
    });
  }
}
