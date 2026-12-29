import { Component, input, output, signal } from '@angular/core';
import { ActionKind } from './action-icon';
import { Alert } from './alert';
import { FormActions } from './form-actions';
import { Modal } from './modal';

/**
 * سبب إجراء لا رجعة فيه (إلغاء مستند، إعادة إلى مسودة…): نص مطلوب يُحفظ في سجل النشاط.
 * الحفظ عند الصفحة المستدعية (submitted)، وتمرّر خطأ الخادم في error وحالة الانشغال في busy. حقل قبل السبب يُمرَّر داخله.
 */
@Component({
  selector: 'app-reason-dialog',
  imports: [Modal, Alert, FormActions],
  styleUrl: '../styles/data-tools.scss',
  template: `
    <app-modal [heading]="heading()" [subheading]="subheading()" [busy]="busy()" (closed)="closed.emit()">
      <form (submit)="$event.preventDefault(); send()">
        <div class="modal-body form-stack">
          <app-alert [message]="error()" />
          @if (hint()) { <p class="alert alert-warning" role="status">{{ hint() }}</p> }
          <ng-content />
          <label class="form-field"><span class="form-label">{{ label() }}</span>
            <textarea #box rows="4" maxlength="1000" [value]="reason()" (input)="reason.set(box.value)"></textarea>
          </label>
        </div>
        <app-form-actions [action]="action()" [busy]="busy()" [disabled]="!reason().trim()" [label]="confirmLabel()" busyLabel="جارٍ التنفيذ…" (dismissed)="closed.emit()" />
      </form>
    </app-modal>
  `,
})
export class ReasonDialog {
  heading = input.required<string>();
  subheading = input('');
  label = input('السبب');
  hint = input('');
  confirmLabel = input('تأكيد');
  /** أيقونة زر التأكيد؛ null = بلا أيقونة */
  action = input<ActionKind | null>(null);
  busy = input(false);
  error = input('');
  submitted = output<string>();
  closed = output<void>();

  reason = signal('');

  send() {
    const text = this.reason().trim();
    if (text && !this.busy()) this.submitted.emit(text);
  }
}
