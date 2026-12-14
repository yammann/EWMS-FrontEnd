import { Component, OnInit, inject, input, output, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { integer } from '@core/utils/validators';
import { Alert } from '@shared/ui/alert';
import { FormActions } from '@shared/ui/form-actions';
import { Modal } from '@shared/ui/modal';
import { trackRequest } from '@shared/ui/track-request';
import { StudyDocumentsService } from '../../data-access/study-documents.service';
import { StudyResponse } from '../../data-access/studies.models';

/**
 * «المدة اللازمة لإعداد الدراسة» بتقدير مكتب التخطيط (2026-12-10): حقل منفصل عن مدة جزء التخطيط (requiredDays)،
 * يحفظه من يملك SetStudyPlanningOfficeDuration في نافذة جزء التخطيط نفسها (علم canEditPlanningOfficeDays).
 * اختياري لا يمنع التوقيع، والفراغ يمسحه.
 */
@Component({
  selector: 'app-study-response-office-days-dialog',
  imports: [ReactiveFormsModule, Modal, Alert, FormActions],
  styleUrls: ['../../../../shared/styles/data-tools.scss', '../../styles/study-form.scss'],
  template: `
    <app-modal heading="مدة مكتب التخطيط" [subheading]="'إشعار الرد ' + response().responseNumber" [busy]="saving()" (closed)="closed.emit()">
      <form [formGroup]="form" (ngSubmit)="save()">
        <div class="modal-body form-stack">
          <app-alert [message]="error()" />
          <label class="form-field"><span class="form-label">المدة اللازمة لإعداد الدراسة (يوم تقويمي) <small class="hint">اختياري</small></span>
            <input autocomplete="off" type="number" formControlName="planningOfficeDays" min="1" max="3650" step="1">
            @if (form.controls.planningOfficeDays.invalid) { <small class="form-error">بين 1 و3650 يوماً</small> }</label>
          <p class="hint">تقدير مكتب التخطيط، منفصل عن المدة في جزء التخطيط ولا يمنع التوقيع. اتركه فارغاً لمسحه.</p>
        </div>
        <app-form-actions [busy]="saving()" [disabled]="form.invalid" label="حفظ" busyLabel="جارٍ الحفظ…" (dismissed)="closed.emit()" />
      </form>
    </app-modal>
  `,
})
export class StudyResponseOfficeDaysDialog implements OnInit {
  private service = inject(StudyDocumentsService);

  response = input.required<StudyResponse>();
  saved = output<StudyResponse>();
  closed = output<void>();

  saving = signal(false);
  error = signal('');

  form = inject(FormBuilder).nonNullable.group({
    planningOfficeDays: [null as number | null, [Validators.min(1), Validators.max(3650), integer]],
  });

  ngOnInit() {
    this.form.patchValue({ planningOfficeDays: this.response().planningOfficeDays ?? null });
  }

  save() {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.saving()) return;
    const r = this.response();
    trackRequest(
      this.service.updateResponsePlanningOfficeDays(r.id, {
        planningOfficeDays: this.form.getRawValue().planningOfficeDays,
        rowVersion: r.rowVersion,
      }),
      this.saving,
      this.error,
      (saved) => this.saved.emit(saved),
    );
  }
}
