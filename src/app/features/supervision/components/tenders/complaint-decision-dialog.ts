import {
  Component,
  ElementRef,
  OnInit,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { localDateInput } from '@core/utils/format';
import { Alert } from '@shared/ui/alert';
import { DateInput } from '@shared/ui/date-input';
import { FormActions } from '@shared/ui/form-actions';
import { Modal } from '@shared/ui/modal';
import { ToastService } from '@shared/ui/toast.service';
import { trackRequest } from '@shared/ui/track-request';
import { SupervisionComplaintsService } from '../../data-access/supervision-tenders.service';
import { ComplaintDecision, SupervisionComplaint } from '../../data-access/supervision.models';
import { formReady } from '../../utils/reveal-invalid';

const TEXTS: Record<number, { heading: string; done: string; hint: string }> = {
  [ComplaintDecision.Accepted]: {
    heading: 'قبول التظلم',
    done: 'قُبل التظلم',
    hint: 'القبول لا يغيّر نتيجة العرض وحده. إن لزم تغييرها يُعاد محضر الفض إلى مسودة، ثم يُعاد التقييم.',
  },
  [ComplaintDecision.Rejected]: {
    heading: 'رفض التظلم',
    done: 'رُفض التظلم',
    hint: 'تبقى نتيجة العرض كما هي.',
  },
  [ComplaintDecision.Pending]: {
    heading: 'التراجع عن القرار',
    done: 'عاد التظلم بانتظار البت',
    hint: 'يعود التظلم بانتظار البت، ويبقى القرار السابق في سجل النشاط.',
  },
};

/** البت في تظلم بقبوله أو رفضه بتاريخ ونص، أو التراجع عن القرار بسبب */
@Component({
  selector: 'app-complaint-decision-dialog',
  imports: [ReactiveFormsModule, Alert, DateInput, FormActions, Modal],
  styleUrls: [
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/form-sections.scss',
  ],
  template: `
    @let c = complaint();
    <app-modal [heading]="texts().heading" [subheading]="c.contractorName + '، ' + c.tenderNumber" [busy]="saving()" (closed)="closed.emit()">
      <form [formGroup]="form" (ngSubmit)="save()">
        <div class="modal-body form-stack">
          <app-alert [message]="error()" />
          <p class="alert alert-warning" role="status">{{ texts().hint }}</p>
          @if (dated()) {
            <label class="form-field"><span class="form-label">تاريخ القرار</span>
              <app-date-input formControlName="decidedAt" [min]="c.filedAt.slice(0, 10)" [max]="today" />
              @if (form.controls.decidedAt.touched && form.controls.decidedAt.invalid) { <small class="form-error">أدخل تاريخ القرار</small> }</label>
          }
          <label class="form-field"><span class="form-label">{{ dated() ? 'نص القرار' : 'السبب' }}</span>
            <textarea rows="4" formControlName="note" maxlength="1000"></textarea>
            @if (form.controls.note.touched && form.controls.note.invalid) { <small class="form-error">{{ dated() ? 'اكتب نص القرار' : 'اكتب السبب' }}</small> }</label>
        </div>
        <app-form-actions [busy]="saving()" [label]="texts().heading" (dismissed)="closed.emit()" />
      </form>
    </app-modal>`,
})
export class ComplaintDecisionDialog implements OnInit {
  private service = inject(SupervisionComplaintsService);
  private toast = inject(ToastService);
  private host = inject<ElementRef<HTMLElement>>(ElementRef);

  complaint = input.required<SupervisionComplaint>();
  /** من ComplaintDecision؛ Pending = تراجع عن القرار */
  decision = input.required<number>();
  saved = output<SupervisionComplaint>();
  closed = output<void>();

  texts = computed(() => TEXTS[this.decision()]!);
  dated = computed(() => this.decision() !== ComplaintDecision.Pending);
  today = localDateInput();
  saving = signal(false);
  error = signal('');
  form = inject(FormBuilder).nonNullable.group({
    decidedAt: [this.today, Validators.required],
    note: ['', [Validators.required, Validators.pattern(/\S/)]],
  });

  ngOnInit() {
    if (!this.dated()) this.form.controls.decidedAt.disable();
  }

  save() {
    if (this.saving() || !formReady(this.form, this.host)) return;
    const { decidedAt, note } = this.form.getRawValue();
    const { id, rowVersion } = this.complaint();
    const body = {
      decision: this.decision(),
      note: note.trim(),
      decidedAt: this.dated() ? decidedAt : null,
      rowVersion,
    };
    trackRequest(this.service.decide(id, body), this.saving, this.error, (saved) => {
      this.toast.success(this.texts().done, 'save');
      this.saved.emit(saved);
    });
  }
}
