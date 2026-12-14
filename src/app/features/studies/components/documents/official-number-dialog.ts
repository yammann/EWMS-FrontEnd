import { Component, inject, input, output, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { LETTERS_AND_DIGITS_HINT, lettersAndDigits } from '@core/utils/validators';
import { Alert } from '@shared/ui/alert';
import { FormActions } from '@shared/ui/form-actions';
import { Modal } from '@shared/ui/modal';
import { trackRequest } from '@shared/ui/track-request';
import { StudyDocumentsService } from '../../data-access/study-documents.service';
import {
  StudyRequest,
  VERBAL_REQUEST_NUMBER,
  notVerbalPlaceholder,
} from '../../data-access/studies.models';

/**
 * وصل الكتاب الرسمي لطلب شفهي: الرقم الرسمي يحل محل XXX في الطلب وفي كود التكليف والمشروع المولّد به،
 * في أي مرحلة ما لم يُلغَ الطلب (canSetOfficialNumber من الخادم).
 */
@Component({
  selector: 'app-study-official-number-dialog',
  imports: [ReactiveFormsModule, Modal, Alert, FormActions],
  styleUrls: ['../../../../shared/styles/data-tools.scss', '../../styles/study-form.scss'],
  template: `
    <app-modal heading="تسجيل الرقم الرسمي" [subheading]="'طلب شفهي — ' + request().mainBeneficiary" [busy]="saving()" (closed)="closed.emit()">
      <form [formGroup]="form" (ngSubmit)="save()">
        <div class="modal-body form-stack">
          <app-alert [message]="error()" />
          <label class="form-field"><span class="form-label">رقم الطلب من الديوان المركزي</span>
            <input autocomplete="off" formControlName="requestNumber" maxlength="30" dir="auto" required>
            @if (form.controls.requestNumber.touched && form.controls.requestNumber.invalid) {
              <small class="form-error">{{ form.controls.requestNumber.hasError('verbalNumber') ? '«' + placeholder + '» رقم الطلب الشفهي، أدخل الرقم الرسمي.'
                : form.controls.requestNumber.hasError('lettersAndDigits') ? lettersHint + '.' : 'أدخل رقم الطلب.' }}</small>
            }
          </label>
          <p class="hint">يحل الرقم محل «{{ placeholder }}» في الطلب، وفي كود التكليف والمشروع إن صدرا، ويُسجَّل التغيير في سجل الدراسة.</p>
        </div>
        <app-form-actions [busy]="saving()" [disabled]="form.invalid" label="تسجيل" busyLabel="جارٍ الحفظ…" (dismissed)="closed.emit()" />
      </form>
    </app-modal>
  `,
})
export class StudyOfficialNumberDialog {
  private service = inject(StudyDocumentsService);

  request = input.required<StudyRequest>();
  saved = output<StudyRequest>();
  closed = output<void>();

  placeholder = VERBAL_REQUEST_NUMBER;
  lettersHint = LETTERS_AND_DIGITS_HINT;
  saving = signal(false);
  error = signal('');

  form = inject(FormBuilder).nonNullable.group({
    requestNumber: [
      '',
      [
        Validators.required,
        Validators.pattern(/\S/),
        Validators.maxLength(30),
        lettersAndDigits,
        notVerbalPlaceholder,
      ],
    ],
  });

  save() {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.saving()) return;
    const r = this.request();
    trackRequest(
      this.service.setOfficialNumber(r.id, this.form.getRawValue().requestNumber, r.rowVersion),
      this.saving,
      this.error,
      (saved) => this.saved.emit(saved),
    );
  }
}
