import {
  Component,
  ElementRef,
  OnInit,
  booleanAttribute,
  inject,
  input,
  output,
} from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { maxDecimals } from '@core/utils/validators';
import { Alert } from '@shared/ui/alert';
import { FormActions } from '@shared/ui/form-actions';
import { Modal } from '@shared/ui/modal';
import { formReady } from '../../utils/reveal-invalid';

/**
 * سعر صرف عقد بالدولار (ليرة للدولار): لتعديله في عقد قائم (required)، أو اختيارياً عند إنشاء العقد من الترسية.
 * الطلب نفسه عند من يفتحها.
 */
@Component({
  selector: 'app-exchange-rate-dialog',
  imports: [ReactiveFormsModule, Alert, FormActions, Modal],
  styleUrls: [
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/form-sections.scss',
  ],
  template: `
    <app-modal [heading]="heading()" [subheading]="subheading()" [busy]="busy()" (closed)="closed.emit()">
      <form [formGroup]="form" (ngSubmit)="save()">
        <div class="modal-body form-stack">
          <app-alert [message]="error()" />
          <p class="hint">{{ note() }}</p>
          <label class="form-field"><span class="form-label">سعر الصرف (ل.س للدولار) @if (!required()) { <small class="hint">(اختياري)</small> }</span>
            <input autocomplete="off" type="number" min="0" step="any" formControlName="rate">
            @if (form.controls.rate.touched && form.controls.rate.invalid) { <small class="form-error">رقم موجب، بست منازل على الأكثر</small> }</label>
        </div>
        <app-form-actions [busy]="busy()" [label]="action()" (dismissed)="closed.emit()" />
      </form>
    </app-modal>`,
})
export class ExchangeRateDialog implements OnInit {
  private host = inject<ElementRef<HTMLElement>>(ElementRef);

  heading = input.required<string>();
  subheading = input('');
  note = input.required<string>();
  action = input('حفظ');
  value = input<number | null>(null);
  required = input(false, { transform: booleanAttribute });
  busy = input(false);
  error = input('');
  confirmed = output<number | null>();
  closed = output<void>();

  form = new FormGroup({
    rate: new FormControl<number | null>(null, [
      Validators.min(0.000001),
      Validators.max(1_000_000_000),
      maxDecimals(6),
    ]),
  });

  ngOnInit() {
    if (this.required()) this.form.controls.rate.addValidators(Validators.required);
    this.form.controls.rate.reset(this.value());
  }

  save() {
    if (this.busy() || !formReady(this.form, this.host)) return;
    this.confirmed.emit(this.form.controls.rate.value);
  }
}
