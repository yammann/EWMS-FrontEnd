import { Component, ElementRef, OnInit, inject, input, output, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { localDateInput } from '@core/utils/format';
import { Alert } from '@shared/ui/alert';
import { DateInput } from '@shared/ui/date-input';
import { FormActions } from '@shared/ui/form-actions';
import { Modal } from '@shared/ui/modal';
import { ToastService } from '@shared/ui/toast.service';
import { trackRequest } from '@shared/ui/track-request';
import { SupervisionAnnexesService } from '../../data-access/supervision-changes.service';
import { SupervisionContractAnnex } from '../../data-access/supervision.models';
import { formReady } from '../../utils/reveal-invalid';

/** ملحق العقد: نصه وتاريخه وحدهما؛ جهة الطلب والقيمة والمدة من أمر التغيير */
@Component({
  selector: 'app-annex-form-dialog',
  imports: [ReactiveFormsModule, Alert, DateInput, FormActions, Modal],
  template: `
    <app-modal [heading]="annex() ? 'تعديل الملحق' : 'ملحق العقد'" [subheading]="annex()?.document?.number ?? changeNumber()" [busy]="saving()" (closed)="closed.emit()">
      <form [formGroup]="form" (ngSubmit)="save()">
        <div class="modal-body form-stack">
          <app-alert [message]="error()" />
          <label class="form-field"><span class="form-label">تاريخ الملحق</span><app-date-input formControlName="documentDate" [max]="today" />
            @if (form.controls.documentDate.touched && form.controls.documentDate.invalid) { <small class="form-error">أدخل تاريخ الملحق</small> }</label>
          <label class="form-field"><span class="form-label">الرقم على الورقة <small class="hint">(اختياري)</small></span><input autocomplete="off" formControlName="paperNumber" maxlength="50" dir="auto"></label>
          <label class="form-field"><span class="form-label">نص الملحق <small class="hint">(اختياري)</small></span><textarea rows="5" formControlName="summary" maxlength="2000"></textarea></label>
        </div>
        <app-form-actions [busy]="saving()" [label]="annex() ? 'حفظ' : 'حفظ ومتابعة'" (dismissed)="closed.emit()" />
      </form>
    </app-modal>`,
  styleUrls: [
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/form-sections.scss',
  ],
})
export class AnnexFormDialog implements OnInit {
  private service = inject(SupervisionAnnexesService);
  private toast = inject(ToastService);
  private host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** null = ملحق جديد للأمر `changeId` */
  annex = input<SupervisionContractAnnex | null>(null);
  changeId = input(0);
  changeNumber = input('');
  saved = output<SupervisionContractAnnex>();
  closed = output<void>();

  today = localDateInput();
  saving = signal(false);
  error = signal('');
  form = new FormGroup({
    documentDate: new FormControl('', { nonNullable: true, validators: Validators.required }),
    paperNumber: new FormControl('', { nonNullable: true }),
    summary: new FormControl('', { nonNullable: true }),
  });

  ngOnInit() {
    const d = this.annex()?.document;
    this.form.reset({
      documentDate: d?.documentDate.slice(0, 10) ?? this.today,
      paperNumber: d?.paperNumber ?? '',
      summary: d?.summary ?? '',
    });
  }

  save() {
    if (this.saving() || !formReady(this.form, this.host)) return;
    const a = this.annex();
    const v = this.form.getRawValue();
    const body = {
      changeId: a?.change.document.id ?? this.changeId(),
      documentDate: v.documentDate,
      paperNumber: v.paperNumber.trim() || null,
      summary: v.summary.trim() || null,
      rowVersion: a?.document.rowVersion ?? null,
    };
    const call = a ? this.service.update(a.document.id, body) : this.service.create(body);
    trackRequest(call, this.saving, this.error, (saved) => {
      this.toast.success(a ? 'حُفظ التعديل' : `أُضيف الملحق ${saved.document.number}`, 'save');
      this.saved.emit(saved);
    });
  }
}
