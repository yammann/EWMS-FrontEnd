import { Component, ElementRef, OnInit, inject, input, output, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { Alert } from '@shared/ui/alert';
import { FormActions } from '@shared/ui/form-actions';
import { Modal } from '@shared/ui/modal';
import { ToastService } from '@shared/ui/toast.service';
import { trackRequest } from '@shared/ui/track-request';
import { SupervisionTendersService } from '../../data-access/supervision-tenders.service';
import { SupervisionTender } from '../../data-access/supervision.models';
import { formReady } from '../../utils/reveal-invalid';
import { moneyValidators } from '../../utils/tender-form';

/** السعر السري: يُحدَّد أو يُمسح قبل إدخال أول سعر عرض، ولا يراه إلا من يملك صلاحيته */
@Component({
  selector: 'app-tender-secret-dialog',
  imports: [ReactiveFormsModule, Alert, FormActions, Modal],
  styleUrl: '../../../../shared/styles/data-tools.scss',
  template: `
    <app-modal heading="السعر السري" [subheading]="tender().title" [busy]="saving()" (closed)="closed.emit()">
      <form [formGroup]="form" (ngSubmit)="save()">
        <div class="modal-body form-stack">
          <app-alert [message]="error()" />
          <p class="hint">تُقارن به أسعار العروض. يراه من يملك صلاحيته وحده، ويراه غيره «مسجَّل» بلا رقمه. ويُقفل عند إدخال أول سعر.</p>
          <label class="form-field"><span class="form-label">السعر ({{ tender().currencyName }})</span>
            <input autocomplete="off" type="number" min="0" step="any" formControlName="value">
            @if (form.controls.value.touched && form.controls.value.invalid) { <small class="form-error">رقم أكبر من صفر، بمنزلتين على الأكثر</small> }
            @else if (tender().hasSecretValue) { <small class="hint">اتركه فارغاً لمسح السعر المسجَّل.</small> }</label>
        </div>
        <app-form-actions [busy]="saving()" label="حفظ السعر" (dismissed)="closed.emit()" />
      </form>
    </app-modal>`,
})
export class TenderSecretDialog implements OnInit {
  private service = inject(SupervisionTendersService);
  private toast = inject(ToastService);
  private host = inject<ElementRef<HTMLElement>>(ElementRef);

  tender = input.required<SupervisionTender>();
  saved = output<SupervisionTender>();
  closed = output<void>();

  saving = signal(false);
  error = signal('');
  form = new FormGroup({ value: new FormControl<number | null>(null, moneyValidators) });

  ngOnInit() {
    this.form.reset({ value: this.tender().secretValue });
  }

  save() {
    if (this.saving() || !formReady(this.form, this.host)) return;
    const { value } = this.form.getRawValue();
    const { id, rowVersion } = this.tender();
    const call = this.service.secretValue(id, { value, rowVersion });
    trackRequest(call, this.saving, this.error, (saved) => {
      this.toast.success(value === null ? 'مُسح السعر السري' : 'حُفظ السعر السري', 'save');
      this.saved.emit(saved);
    });
  }
}
