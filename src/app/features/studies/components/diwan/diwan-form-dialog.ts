import { Component, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { localDateInput } from '@core/utils/format';
import { LETTERS_AND_DIGITS_HINT, lettersAndDigits } from '@core/utils/validators';
import { Alert } from '@shared/ui/alert';
import { FormActions } from '@shared/ui/form-actions';
import { Modal } from '@shared/ui/modal';
import { trackRequest } from '@shared/ui/track-request';
import { StudyDiwanService } from '../../data-access/study-diwan.service';
import { StudyDiwanStage, StudyDiwanTransaction } from '../../data-access/studies.models';
import { dateOnly } from '../../utils/document-meta';
import { optional } from '../../utils/form-rows';

import { DateInput } from '@shared/ui/date-input';
/**
 * نموذج موظف الديوان (بلا قرار):
 * - معاملة جديدة: الصادر إلى الديوان المركزي لرد معتمد.
 * - معاملة لديه: الوارد فقط (رقم الرد المركزي وتاريخه، أو رد شفهي بتاريخه فقط)؛ الصادر المسجَّل يُرسَل كما هو.
 * - «جاهزة لصادر جديد» (بعد تعديل الرد): صادر جديد على المعاملة نفسها، والرد المركزي يُسجَّل حين يرد.
 */
@Component({
  selector: 'app-study-diwan-form-dialog',
  imports: [DateInput, ReactiveFormsModule, Modal, Alert, FormActions],
  styleUrls: ['../../../../shared/styles/data-tools.scss', '../../styles/study-form.scss'],
  template: `
    <app-modal [heading]="heading()" [subheading]="subheading()" [busy]="saving()" (closed)="closed.emit()">
      <form [formGroup]="form" (ngSubmit)="save()">
        <div class="modal-body form-stack">
          <app-alert [message]="error()" />
          <div class="form-grid-2">
            @if (withReply()) {
              <!-- الوارد فقط: الصادر مسجَّل من قبل ويُرسَل كما هو -->
              <label class="form-field"><span class="form-label">رقم الرد المركزي</span><input autocomplete="off" formControlName="replyNumber" maxlength="50" dir="auto"
                     [placeholder]="verbal() ? 'رد شفهي — بلا رقم' : ''">
                @if (form.controls.replyNumber.invalid) { <small class="form-error">{{ lettersHint }}</small> }</label>
              <label class="form-field"><span class="form-label">تاريخ الرد المركزي</span><app-date-input formControlName="replyDate" />
                @if (form.hasError('range')) { <small class="form-error">لا يسبق تاريخ الصادر ({{ form.controls.dispatchDate.value }})</small> }</label>
              <label class="check full"><input type="checkbox" formControlName="replyIsVerbal">
                <span>رد شفهي <small class="hint">— بلا رقم ولا كتاب: يكفي تاريخه</small></span></label>
            } @else {
              <label class="form-field"><span class="form-label">رقم الصادر</span><input autocomplete="off" formControlName="dispatchNumber" maxlength="50" dir="auto">
                @if (form.controls.dispatchNumber.touched && form.controls.dispatchNumber.invalid) { <small class="form-error">{{ form.controls.dispatchNumber.hasError('lettersAndDigits') ? lettersHint : 'رقم الصادر مطلوب' }}</small> }</label>
              <label class="form-field"><span class="form-label">تاريخ الصادر</span><app-date-input formControlName="dispatchDate" /></label>
            }
            <label class="form-field full"><span class="form-label">ملاحظات <small class="hint">(اختياري)</small></span>
              <textarea formControlName="notes" rows="3" maxlength="1000"></textarea></label>
          </div>
          @if (withReply()) {
            <p class="hint">{{ verbal()
              ? 'الرد الشفهي يُرسَل إلى رئيس الفرع بتاريخه فقط، بلا رقم ولا صورة كتاب.'
              : 'الإرسال إلى رئيس الفرع يتطلب رقم الرد وتاريخه وصورة الكتاب في المرفقات.' }}</p>
          }
        </div>
        <app-form-actions [busy]="saving()" [disabled]="form.invalid" label="حفظ" busyLabel="جارٍ الحفظ…" (dismissed)="closed.emit()" />
      </form>
    </app-modal>
  `,
})
export class StudyDiwanFormDialog implements OnInit {
  private service = inject(StudyDiwanService);

  /** معاملة جديدة: الرد المعتمد */
  response = input<{ id: number; responseNumber: string } | null>(null);
  /** تعديل: المعاملة القائمة */
  transaction = input<StudyDiwanTransaction | null>(null);
  saved = output<StudyDiwanTransaction>();
  closed = output<void>();

  lettersHint = LETTERS_AND_DIGITS_HINT;
  saving = signal(false);
  error = signal('');

  private newRound = computed(() => this.transaction()?.stage === StudyDiwanStage.ReadyToResend);
  withReply = computed(() => !!this.transaction() && !this.newRound());
  heading = computed(() =>
    !this.transaction()
      ? 'تسجيل الصادر إلى الديوان المركزي'
      : this.newRound()
        ? 'صادر جديد على المعاملة'
        : 'الوارد — الرد المركزي',
  );
  subheading = computed(() => {
    const t = this.transaction();
    return t
      ? `${t.transactionNumber} — ${t.responseNumber}`
      : 'إشعار الرد ' + (this.response()?.responseNumber ?? '');
  });

  form = inject(FormBuilder).nonNullable.group(
    {
      dispatchNumber: [
        '',
        [Validators.required, Validators.pattern(/\S/), Validators.maxLength(50), lettersAndDigits],
      ],
      dispatchDate: [localDateInput(), Validators.required],
      replyNumber: ['', [Validators.maxLength(50), lettersAndDigits]],
      replyDate: [''],
      replyIsVerbal: [false],
      notes: ['', Validators.maxLength(1000)],
    },
    {
      validators: (group) => {
        const dispatch = group.get('dispatchDate')?.value,
          reply = group.get('replyDate')?.value;
        return dispatch && reply && reply < dispatch ? { range: true } : null;
      },
    },
  );

  /** الرد الشفهي بلا رقم: يُعطَّل حقل الرقم ويُفرَّغ */
  verbal = toSignal(this.form.controls.replyIsVerbal.valueChanges, { initialValue: false });
  private verbalWatch = this.form.controls.replyIsVerbal.valueChanges
    .pipe(takeUntilDestroyed())
    .subscribe((on) => {
      const number = this.form.controls.replyNumber;
      if (on) number.disable({ emitEvent: false });
      else number.enable({ emitEvent: false });
    });

  ngOnInit() {
    const t = this.transaction();
    if (!t) return;
    // الصادر الجديد يبدأ فارغاً: لا يُعاد صادر الجولة السابقة
    if (this.newRound()) this.form.patchValue({ notes: t.notes ?? '' });
    else
      this.form.patchValue({
        dispatchNumber: t.dispatchNumber,
        dispatchDate: dateOnly(t.dispatchDate),
        replyNumber: t.replyNumber ?? '',
        replyDate: dateOnly(t.replyDate),
        replyIsVerbal: !!t.replyIsVerbal,
        notes: t.notes ?? '',
      });
  }

  save() {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.saving()) return;
    const v = this.form.getRawValue();
    const t = this.transaction();
    const verbal = this.withReply() && v.replyIsVerbal;
    const body = {
      responseId: t?.responseId ?? this.response()!.id,
      dispatchNumber: v.dispatchNumber.trim(),
      dispatchDate: v.dispatchDate,
      replyNumber: this.withReply() && !verbal ? optional(v.replyNumber) : null,
      replyDate: this.withReply() ? v.replyDate || null : null,
      replyIsVerbal: verbal,
      notes: optional(v.notes),
      rowVersion: t?.rowVersion ?? null,
    };
    trackRequest(
      t ? this.service.update(t.id, body) : this.service.create(body),
      this.saving,
      this.error,
      (saved) => this.saved.emit(saved),
    );
  }
}
