import { Component, ElementRef, computed, inject, input, output, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ActionButton } from '@shared/ui/action-button';
import { Alert } from '@shared/ui/alert';
import { trackRequest } from '@shared/ui/track-request';
import { SupervisionApprovalsService } from '../../data-access/supervision-approvals.service';
import { SupervisionDocument, SupervisionSignature } from '../../data-access/supervision.models';
import { formReady } from '../../utils/reveal-invalid';
import { Decision } from '../../utils/signing-steps';

const CHOICES = [
  { value: Decision.Approved, label: 'موافق' },
  { value: Decision.ApprovedWithNotes, label: 'موافق مع ملاحظات' },
  { value: Decision.Rejected, label: 'مرفوض' },
] as const;

/**
 * قراري على توقيع حان دوري فيه. الملاحظة إلزامية مع القبول بملاحظات ومع الرفض، والحسم لمخالصات الأقسام وحدها.
 * يُحفظ مع القرار اسم صاحبه وصورة توقيعه وقتها.
 */
@Component({
  selector: 'app-decision-form',
  imports: [ReactiveFormsModule, RouterLink, ActionButton, Alert],
  styleUrls: ['../../../../shared/styles/data-tools.scss'],
  template: `
    <form [formGroup]="form" (ngSubmit)="save()">
      <app-alert [message]="error()" />
      <fieldset class="choices" aria-label="القرار">
        @for (c of choices; track c.value) {
          <label class="choice" [class.on]="decision() === c.value" [class.reject]="c.value === rejected">
            <input type="radio" formControlName="decision" [value]="c.value"> {{ c.label }}
          </label>
        }
      </fieldset>
      <div class="fields" [class.with-deduction]="deducts()">
        @if (deducts()) {
          <label class="form-field"><span class="form-label">قيمة الحسم بعملة العقد <small class="hint">(اختياري)</small></span>
            <input type="number" inputmode="decimal" min="0" step="0.01" formControlName="deduction">
            @if (form.controls.deduction.touched && form.controls.deduction.invalid) { <small class="form-error">مبلغ موجب بمنزلتين على الأكثر</small> }</label>
        }
        <label class="form-field"><span class="form-label">{{ decision() === rejected ? 'سبب الرفض' : 'الملاحظة' }} @if (!needsNote()) { <small class="hint">(اختياري)</small> }</span>
          <textarea rows="2" formControlName="note" maxlength="1000"></textarea>
          @if (form.controls.note.touched && form.controls.note.invalid) { <small class="form-error">{{ decision() === rejected ? 'اكتب سبب الرفض، به يصحّح من أعدّها' : 'اكتب الملاحظة' }}</small> }</label>
      </div>
      <div class="foot">
        <button type="submit" class="btn" [class.btn-danger]="decision() === rejected" appAction="save" [busy]="saving()" busyLabel="جارٍ الحفظ…">{{ decision() === rejected ? 'رفض الوثيقة' : 'توقيع' }}</button>
        @if (decision() === rejected) { <small class="hint">يتوقف التوقيع وتعود الوثيقة إلى من أعدّها.</small> }
        @else if (savedSignature() === false) { <small class="hint">لا توقيع محفوظ لك، فيبقى مربعك فارغاً في الورقة المطبوعة. <a routerLink="/profile">أضف توقيعك</a></small> }
        @else { <small class="hint">يُحفظ مع القرار اسمك وتوقيعك الحالي.</small> }
      </div>
    </form>`,
  styles: [
    `
    form { display: grid; gap: 12px; padding: 14px; border-radius: var(--radius-sm); background: var(--surface); box-shadow: inset 0 0 0 1px var(--border); }
    .choices { display: flex; flex-wrap: wrap; gap: 8px; margin: 0; padding: 0; border: 0; }
    .choice { display: inline-flex; align-items: center; gap: 8px; min-height: 40px; padding: 0 14px; border: 1px solid var(--border); border-radius: var(--radius-full); cursor: pointer; }
    .choice.on { border-color: var(--brand-600); background: var(--brand-50); }
    .choice.reject.on { border-color: var(--danger-500); background: var(--danger-100); }
    .fields { display: grid; gap: 12px; }
    .fields.with-deduction { grid-template-columns: minmax(0, 220px) minmax(0, 1fr); }
    .foot { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 14px; }
    .foot .hint { font-size: var(--text-sm); color: var(--ink-600); }
    @media (max-width: 620px) { .fields.with-deduction { grid-template-columns: minmax(0, 1fr); } }
  `,
  ],
})
export class DecisionForm {
  private service = inject(SupervisionApprovalsService);
  private host = inject<ElementRef<HTMLElement>>(ElementRef);

  signature = input.required<SupervisionSignature>();
  /** null = غير معروف (لا يملك صلاحية توقيعه المحفوظ) */
  savedSignature = input<boolean | null>(null);
  decided = output<SupervisionDocument>();

  readonly choices = CHOICES;
  readonly rejected = Decision.Rejected;
  saving = signal(false);
  error = signal('');
  form = new FormGroup({
    decision: new FormControl<number>(Decision.Approved, { nonNullable: true }),
    note: new FormControl('', { nonNullable: true }),
    deduction: new FormControl<number | null>(null, [
      Validators.min(0),
      Validators.pattern(/^\d+(\.\d{1,2})?$/),
    ]),
  });
  decision = toSignal(this.form.controls.decision.valueChanges, {
    initialValue: this.form.controls.decision.value,
  });
  needsNote = computed(() => this.decision() !== Decision.Approved);
  /** الرفض يوقف الوثيقة، فلا حسم معه */
  deducts = computed(() => this.signature().isClearance && this.decision() !== Decision.Rejected);

  constructor() {
    const { decision, note } = this.form.controls;
    decision.valueChanges.subscribe((value) => {
      note.setValidators(
        value === Decision.Approved ? null : [Validators.required, Validators.pattern(/\S/)],
      );
      note.markAsUntouched();
      note.updateValueAndValidity();
    });
  }

  save() {
    if (!this.deducts()) this.form.controls.deduction.reset();
    if (this.saving() || !formReady(this.form, this.host)) return;
    const { decision, note, deduction } = this.form.getRawValue();
    const body = {
      decision,
      note: note.trim() || null,
      ...(this.deducts() ? { deductionAmount: deduction } : {}),
    };
    trackRequest(this.service.decide(this.signature().id, body), this.saving, this.error, (doc) =>
      this.decided.emit(doc),
    );
  }
}
