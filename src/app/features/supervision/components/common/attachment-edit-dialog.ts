import { Component, OnInit, inject, input, output, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Alert } from '@shared/ui/alert';
import { FormActions } from '@shared/ui/form-actions';
import { Modal } from '@shared/ui/modal';
import { SearchSelect, SelectOption } from '@shared/ui/search-select';
import { trackRequest } from '@shared/ui/track-request';
import {
  SupervisionAttachment,
  SupervisionEnumValue,
  SupervisionFinding,
} from '../../data-access/supervision.models';
import { SupervisionRecordsService } from '../../data-access/supervision-records.service';

/** نوع المرفق وشرحه بعد الرفع، ولصور الزيارة الملاحظة التي توثّقها */
@Component({
  selector: 'app-attachment-edit-dialog',
  imports: [ReactiveFormsModule, Alert, FormActions, Modal, SearchSelect, SelectOption],
  template: `
    <app-modal heading="نوع المرفق وشرحه" [subheading]="file().fileName" [busy]="saving()" (closed)="closed.emit()">
      <form [formGroup]="form" (ngSubmit)="save()">
        <div class="modal-body form-stack">
          <app-alert [message]="error()" />
          <label class="form-field"><span class="form-label">النوع</span>
            <app-select formControlName="kind">
              @for (k of kinds(); track k.value) { <option [ngValue]="k.value">{{ k.name }}</option> }
            </app-select></label>
          <label class="form-field"><span class="form-label">الشرح</span>
            <textarea formControlName="caption" rows="3" maxlength="300" placeholder="ما الذي تُظهره الصورة، وأين"></textarea></label>
          @if (findings(); as list) {
            <label class="form-field"><span class="form-label">الملاحظة التي يوثّقها</span>
              <app-select formControlName="findingId">
                <option [ngValue]="null">بلا ربط</option>
                @for (f of list; track f.id) { <option [ngValue]="f.id">{{ f.refNumber }} — {{ f.description }}</option> }
              </app-select></label>
          }
        </div>
        <app-form-actions [busy]="saving()" [disabled]="form.invalid" (dismissed)="closed.emit()" />
      </form>
    </app-modal>
  `,
})
export class AttachmentEditDialog implements OnInit {
  private service = inject(SupervisionRecordsService);
  file = input.required<SupervisionAttachment>();
  kinds = input.required<SupervisionEnumValue[]>();
  /** ملاحظات عقد الزيارة؛ null = مرفق لا يُربط بملاحظة */
  findings = input<Pick<SupervisionFinding, 'id' | 'refNumber' | 'description'>[] | null>(null);
  saved = output<SupervisionAttachment>();
  closed = output<void>();

  saving = signal(false);
  error = signal('');
  form = inject(FormBuilder).group({
    kind: [0, Validators.min(1)],
    caption: ['', Validators.maxLength(300)],
    findingId: [null as number | null],
  });

  ngOnInit() {
    const { kind, caption, findingId } = this.file();
    this.form.reset({ kind, caption: caption ?? '', findingId });
  }

  save() {
    if (this.form.invalid) return;
    const v = this.form.getRawValue();
    trackRequest(
      this.service.updateAttachment(this.file().id, {
        kind: v.kind!,
        caption: v.caption?.trim() || null,
        findingId: this.findings() ? v.findingId : null,
      }),
      this.saving,
      this.error,
      (file) => this.saved.emit(file),
    );
  }
}
