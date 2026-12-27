import { Component, OnInit, inject, input, output } from '@angular/core';
import {
  AbstractControl,
  FormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { dayText } from '@core/utils/format';
import { ActionKind } from '@shared/ui/action-icon';
import { Alert } from '@shared/ui/alert';
import { DateInput } from '@shared/ui/date-input';
import { FormActions } from '@shared/ui/form-actions';
import { Modal } from '@shared/ui/modal';
import { dateOnly } from '../../utils/document-meta';

export interface DateReason {
  /** yyyy-MM-dd */
  date: string;
  reason: string;
}

/**
 * تاريخ جديد وسببه الإلزامي: تعديل تاريخ نهاية مشروع أو مرحلة أو مهمة، وإعادة فتح مشروع مسلَّم (نهاية الإصدار الجديد وسببه).
 * الحفظ عند المستدعي (submitted)، ويمرّر خطأ الخادم في error وحالة الانشغال في busy — كنافذة السبب (StudyReasonDialog).
 */
@Component({
  selector: 'app-study-date-reason-dialog',
  imports: [DateInput, ReactiveFormsModule, Modal, Alert, FormActions],
  styleUrl: '../../../../shared/styles/data-tools.scss',
  template: `
    <app-modal [heading]="heading()" [subheading]="subheading()" [busy]="busy()" (closed)="closed.emit()">
      <form [formGroup]="form" (ngSubmit)="send()">
        <div class="modal-body form-stack">
          <app-alert [message]="error()" />
          @if (hint()) { <p class="alert alert-warning" role="status">{{ hint() }}</p> }
          <label class="form-field"><span class="form-label">{{ dateLabel() }}</span>
            <app-date-input formControlName="date" [min]="day(min())" />
            @if (form.controls.date.hasError('early') && !form.controls.date.hasError('appMinDate')) { <small class="form-error">{{ minError() }} ({{ fmt(min()) }})</small> }
            @else if (current()) { <small class="hint">النهاية الحالية {{ fmt(current()) }}</small> }</label>
          <label class="form-field"><span class="form-label">{{ reasonLabel() }}</span>
            <textarea rows="4" formControlName="reason" [attr.maxlength]="maxReason()"></textarea></label>
        </div>
        <app-form-actions [action]="action()" [busy]="busy()" [disabled]="form.invalid" [label]="confirmLabel()" busyLabel="جارٍ التنفيذ…" (dismissed)="closed.emit()" />
      </form>
    </app-modal>
  `,
})
export class StudyDateReasonDialog implements OnInit {
  private fb = inject(FormBuilder);

  heading = input.required<string>();
  subheading = input('');
  hint = input('');
  dateLabel = input('تاريخ النهاية الجديد');
  /** النهاية الحالية: تُعرض ويبدأ منها الحقل، ولا تُقبل نفسها */
  current = input<string | null>(null);
  /** أقل تاريخ مقبول (البداية المخططة، أو اليوم لإصدار جديد) ورسالته */
  min = input<string | null>(null);
  minError = input('لا تسبق البداية المخططة');
  reasonLabel = input('سبب التعديل');
  maxReason = input(500);
  confirmLabel = input('حفظ');
  action = input<ActionKind | null>('save');
  busy = input(false);
  error = input('');
  submitted = output<DateReason>();
  closed = output<void>();

  fmt = dayText;
  day = dateOnly;

  private accepted = (c: AbstractControl): ValidationErrors | null => {
    const date = c.value as string,
      min = dateOnly(this.min());
    if (!date) return null;
    if (min && date < min) return { early: true };
    return date === dateOnly(this.current()) ? { same: true } : null;
  };

  form = this.fb.nonNullable.group({
    date: ['', [Validators.required, this.accepted]],
    reason: ['', [Validators.required, Validators.pattern(/\S/)]],
  });

  ngOnInit() {
    this.form.controls.date.setValue(dateOnly(this.current()));
  }

  send() {
    if (this.form.invalid || this.busy()) return;
    const v = this.form.getRawValue();
    this.submitted.emit({ date: v.date, reason: v.reason.trim() });
  }
}
