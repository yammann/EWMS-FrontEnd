import { Component, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Alert } from '@shared/ui/alert';
import { FormActions } from '@shared/ui/form-actions';
import { Modal } from '@shared/ui/modal';
import { trackRequest } from '@shared/ui/track-request';
import { StudyDiwanService } from '../../data-access/study-diwan.service';
import { StudyDiwanDecision, StudyDiwanTransaction } from '../../data-access/studies.models';

export type DiwanDialogMode = 'refer' | 'revision';

const OPTIONS: Record<DiwanDialogMode, { value: 1 | 2; label: string; hint: string }[]> = {
  refer: [
    { value: 1, label: 'موافقة مركزية', hint: 'تُحال إلى مدير المشاريع لإصدار أمر البدء.' },
    {
      value: 2,
      label: 'رفض مركزي',
      hint: 'تُحال إلى مدير المشاريع ليختار تعديل الرد. سبب الرفض إلزامي.',
    },
  ],
  revision: [
    {
      value: 1,
      label: 'تعديل تخطيطي',
      hint: 'المدة والكوادر والموارد: تعدّله وتوقّعه أنت ثم يوقّع رئيس الفرع، ويبقى توقيع القسم المتابع.',
    },
    {
      value: 2,
      label: 'تعديل فني',
      hint: 'يعود الرد إلى القسم المتابع، ثم يمر بتوقيعه وتوقيع التخطيط ثم رئيس الفرع.',
    },
  ],
};

/** قرار رئيس الفرع (إحالة بموافقة أو رفض)، أو اختيار مدير المشاريع لنوع التعديل بعد الرفض المركزي */
@Component({
  selector: 'app-study-diwan-action-dialog',
  imports: [ReactiveFormsModule, Modal, Alert, FormActions],
  styleUrls: ['../../../../shared/styles/data-tools.scss', '../../styles/study-form.scss'],
  styles: [
    `
    .choice { display: flex; align-items: flex-start; gap: 10px; cursor: pointer; }
    .choice input { margin-top: 3px; }
    .choice span { display: grid; gap: 2px; }
    fieldset { border: 0; margin: 0; padding: 0; display: grid; gap: 10px; }
  `,
  ],
  template: `
    <app-modal [heading]="mode() === 'refer' ? 'إحالة إلى مدير المشاريع' : 'تعديل الرد بعد الرفض المركزي'"
               [subheading]="transaction().transactionNumber + ' — ' + transaction().responseNumber" [busy]="saving()" (closed)="closed.emit()">
      <form [formGroup]="form" (ngSubmit)="save()">
        <div class="modal-body form-stack">
          <app-alert [message]="error()" />
          <fieldset>
            <legend class="form-label">{{ mode() === 'refer' ? 'قرار الديوان المركزي كما في الكتاب' : 'نوع التعديل' }}</legend>
            @for (o of options(); track o.value) {
              <label class="choice"><input type="radio" formControlName="choice" [value]="o.value">
                <span><strong>{{ o.label }}</strong><small class="hint">{{ o.hint }}</small></span></label>
            }
          </fieldset>
          <label class="form-field">
            <span class="form-label">{{ mode() === 'refer' ? 'ملاحظة' : 'سبب التعديل والمطلوب' }}
              @if (!textRequired()) { <small class="hint">(اختياري)</small> }</span>
            <textarea formControlName="text" rows="4" maxlength="1000"></textarea>
            @if (form.controls.text.touched && form.controls.text.invalid) { <small class="form-error">{{ mode() === 'refer' ? 'اذكر سبب الرفض' : 'اذكر سبب التعديل' }}</small> }
          </label>
        </div>
        <app-form-actions [busy]="saving()" [disabled]="form.invalid" [label]="mode() === 'refer' ? 'إحالة' : 'تأكيد'" busyLabel="جارٍ الحفظ…" (dismissed)="closed.emit()" />
      </form>
    </app-modal>
  `,
})
export class StudyDiwanActionDialog implements OnInit {
  private service = inject(StudyDiwanService);

  mode = input.required<DiwanDialogMode>();
  transaction = input.required<StudyDiwanTransaction>();
  saved = output<StudyDiwanTransaction>();
  closed = output<void>();

  saving = signal(false);
  error = signal('');
  options = computed(() => OPTIONS[this.mode()]);

  /** بلا اختيار مسبق: القرار لا يُتّخذ بنقرة */
  form = inject(FormBuilder).nonNullable.group({
    choice: [0 as 0 | 1 | 2, [Validators.required, Validators.min(1)]],
    text: [''],
  });

  ngOnInit() {
    this.form.controls.choice.valueChanges.subscribe(() => this.applyTextRule());
    this.applyTextRule();
  }

  textRequired() {
    return (
      this.mode() === 'revision' || this.form.controls.choice.value === StudyDiwanDecision.Rejected
    );
  }

  private applyTextRule() {
    const text = this.form.controls.text;
    text.setValidators([
      Validators.maxLength(1000),
      ...(this.textRequired() ? [Validators.required, Validators.pattern(/\S/)] : []),
    ]);
    text.updateValueAndValidity();
  }

  save() {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.saving()) return;
    const { choice, text } = this.form.getRawValue();
    const t = this.transaction();
    const call =
      this.mode() === 'refer'
        ? this.service.refer(t.id, choice as 1 | 2, text, t.rowVersion)
        : this.service.requestRevision(t.id, choice as 1 | 2, text, t.rowVersion);
    trackRequest(call, this.saving, this.error, (saved) => this.saved.emit(saved));
  }
}
