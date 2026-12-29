import { DatePipe } from '@angular/common';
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
import { SearchSelect, SelectOption } from '@shared/ui/search-select';
import { ToastService } from '@shared/ui/toast.service';
import { trackRequest } from '@shared/ui/track-request';
import { SupervisionComplaintsService } from '../../data-access/supervision-tenders.service';
import { SupervisionComplaint, SupervisionTender } from '../../data-access/supervision.models';
import { formReady } from '../../utils/reveal-invalid';

/** تظلم عارض من نتيجة عملية: من قدّمه ومتى وماذا طلب. ويُعدَّل ما لم يُبتّ فيه، ومقاوله لا يتغيّر. */
@Component({
  selector: 'app-complaint-form-dialog',
  imports: [
    DatePipe,
    ReactiveFormsModule,
    Alert,
    DateInput,
    FormActions,
    Modal,
    SearchSelect,
    SelectOption,
  ],
  styleUrls: [
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/form-sections.scss',
  ],
  template: `
    @let c = form.controls;
    <app-modal [heading]="complaint() ? 'تعديل التظلم' : 'تسجيل تظلم'" [subheading]="complaint()?.tenderTitle ?? tender()?.title ?? ''" [busy]="saving()" (closed)="closed.emit()">
      <form [formGroup]="form" (ngSubmit)="save()">
        <div class="modal-body form-stack">
          <app-alert [message]="error()" />
          @if (complaint(); as saved) { <p class="context">المتظلم: <strong>{{ saved.contractorName }}</strong></p> }
          @else {
            <label class="form-field"><span class="form-label">المقاول المتظلم</span>
              <app-select formControlName="contractorId">
                <option [ngValue]="0">اختر المقاول</option>
                @for (b of tender()?.bids; track b.id) { <option [ngValue]="b.contractorId">{{ b.contractorName }}، {{ b.statusName }}</option> }
              </app-select>
              @if (c.contractorId.touched && c.contractorId.invalid) { <small class="form-error">اختر المقاول</small> }
              @else { <small class="hint">يتظلم من قدّم عرضاً في العملية.</small> }</label>
          }
          <label class="form-field"><span class="form-label">تاريخ التظلم</span>
            <app-date-input formControlName="filedAt" [min]="earliest()" [max]="today" />
            @if (c.filedAt.touched && c.filedAt.invalid) { <small class="form-error">أدخل تاريخ التظلم</small> }
            @else if (tender()?.opensAt; as opensAt) { <small class="hint">لا يسبق بداية التقديم {{ opensAt | date:'yyyy/MM/dd' }}.</small> }</label>
          <label class="form-field"><span class="form-label">نص التظلم</span>
            <textarea rows="5" formControlName="text" maxlength="2000"></textarea>
            @if (c.text.touched && c.text.invalid) { <small class="form-error">اكتب نص التظلم</small> }</label>
        </div>
        <app-form-actions [busy]="saving()" [label]="complaint() ? 'حفظ' : 'تسجيل التظلم'" (dismissed)="closed.emit()" />
      </form>
    </app-modal>`,
})
export class ComplaintFormDialog implements OnInit {
  private service = inject(SupervisionComplaintsService);
  private toast = inject(ToastService);
  private host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** العملية؛ null = تعديل من قائمة التظلمات كلها */
  tender = input<SupervisionTender | null>(null);
  /** null = تظلم جديد */
  complaint = input<SupervisionComplaint | null>(null);
  saved = output<SupervisionComplaint>();
  closed = output<void>();

  earliest = computed(() => this.tender()?.opensAt?.slice(0, 10) ?? '');
  today = localDateInput();
  saving = signal(false);
  error = signal('');
  form = inject(FormBuilder).nonNullable.group({
    contractorId: [0, Validators.min(1)],
    filedAt: [this.today, Validators.required],
    text: ['', [Validators.required, Validators.pattern(/\S/)]],
  });

  ngOnInit() {
    const saved = this.complaint();
    if (saved)
      this.form.reset({
        contractorId: saved.contractorId,
        filedAt: saved.filedAt.slice(0, 10),
        text: saved.text,
      });
  }

  save() {
    if (this.saving() || !formReady(this.form, this.host)) return;
    const { contractorId, filedAt, text } = this.form.getRawValue();
    const old = this.complaint();
    const body = {
      tenderId: old?.tenderId ?? this.tender()!.id,
      contractorId,
      filedAt,
      text: text.trim(),
      rowVersion: old?.rowVersion ?? null,
    };
    const call = old ? this.service.update(old.id, body) : this.service.create(body);
    trackRequest(call, this.saving, this.error, (saved) => {
      this.toast.success(old ? 'حُفظ التعديل' : 'سُجّل التظلم', 'save');
      this.saved.emit(saved);
    });
  }
}
