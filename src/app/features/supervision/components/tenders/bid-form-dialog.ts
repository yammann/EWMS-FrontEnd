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
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { localDateTimeInput } from '@core/utils/format';
import { Alert } from '@shared/ui/alert';
import { DateInput } from '@shared/ui/date-input';
import { FormActions } from '@shared/ui/form-actions';
import { Modal } from '@shared/ui/modal';
import { SearchSelect } from '@shared/ui/search-select';
import { ToastService } from '@shared/ui/toast.service';
import { trackRequest } from '@shared/ui/track-request';
import { SupervisionBidsService } from '../../data-access/supervision-tenders.service';
import { SupervisionBid, SupervisionTender } from '../../data-access/supervision.models';
import { contractorPicker } from '../../utils/contractor-picker';
import { formReady } from '../../utils/reveal-invalid';

/** سطر في سجل استلام العروض: من قدّمه ومتى وصل ومن سلّمه. ويُسجَّل بعد انتهاء التقديم ما وصل خلاله، حتى يبدأ الفتح. */
@Component({
  selector: 'app-bid-form-dialog',
  imports: [DatePipe, ReactiveFormsModule, Alert, DateInput, FormActions, Modal, SearchSelect],
  styleUrls: [
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/form-sections.scss',
  ],
  template: `
    @let c = form.controls;
    <app-modal [heading]="bid() ? 'تعديل سجل العرض' : 'تسجيل عرض'" [subheading]="tender().title" [busy]="saving()" (closed)="closed.emit()">
      <form [formGroup]="form" (ngSubmit)="save()">
        <div class="modal-body form-stack">
          <app-alert [message]="error()" />
          <p class="context">التقديم من <strong>{{ tender().opensAt | date:'yyyy/MM/dd HH:mm' }}</strong> إلى <strong>{{ tender().closesAt | date:'yyyy/MM/dd HH:mm' }}</strong></p>
          <label class="form-field"><span class="form-label">المقاول</span>
            <app-select formControlName="contractorId" [searchWith]="findContractors" [selectedLabel]="bid()?.contractorName" placeholder="ابحث باسم المقاول" />
            @if (c.contractorId.touched && c.contractorId.invalid) { <small class="form-error">اختر المقاول</small> }
            @else { <small class="hint">لكل مقاول عرض واحد في العملية. الموقوف والمحروم يظهران معطّلين بالسبب.</small> }</label>
          <div class="form-grid-2">
            <label class="form-field"><span class="form-label">وقت الاستلام</span>
              <app-date-input type="datetime-local" formControlName="receivedAt" [min]="opensAt()" [max]="latest()" />
              @if (c.receivedAt.touched && c.receivedAt.invalid) { <small class="form-error">أدخل التاريخ والساعة</small> }
              @else if (outside()) { <small class="form-error">{{ outside() }}</small> }</label>
            <label class="form-field"><span class="form-label">سلّمه <small class="hint">(اختياري)</small></span>
              <input autocomplete="off" formControlName="deliveredBy" maxlength="150"></label>
          </div>
          <label class="form-field"><span class="form-label">ملاحظات <small class="hint">(اختياري)</small></span>
            <textarea rows="2" formControlName="notes" maxlength="500"></textarea></label>
        </div>
        <app-form-actions [busy]="saving()" [label]="bid() ? 'حفظ' : 'تسجيل العرض'" (dismissed)="closed.emit()" />
      </form>
    </app-modal>`,
})
export class BidFormDialog implements OnInit {
  private service = inject(SupervisionBidsService);
  private toast = inject(ToastService);
  private host = inject<ElementRef<HTMLElement>>(ElementRef);

  tender = input.required<SupervisionTender>();
  /** null = عرض جديد */
  bid = input<SupervisionBid | null>(null);
  saved = output<SupervisionBid>();
  closed = output<void>();

  findContractors = contractorPicker(() => this.bid()?.contractorId);
  opensAt = computed(() => this.tender().opensAt?.slice(0, 16) ?? '');
  private closesAt = computed(() => this.tender().closesAt?.slice(0, 16) ?? '');
  private now = localDateTimeInput();
  /** لا يُسجَّل استلام في المستقبل، ولا بعد نهاية التقديم */
  latest = computed(() =>
    this.closesAt() && this.closesAt() < this.now ? this.closesAt() : this.now,
  );

  saving = signal(false);
  error = signal('');
  form = inject(FormBuilder).nonNullable.group({
    contractorId: [0, Validators.min(1)],
    receivedAt: ['', Validators.required],
    deliveredBy: '',
    notes: '',
  });
  private receivedAt = toSignal(this.form.controls.receivedAt.valueChanges, { initialValue: '' });
  outside = computed(() => {
    const at = this.receivedAt();
    if (!at) return '';
    if (at < this.opensAt()) return 'قبل بداية التقديم';
    if (this.closesAt() && at > this.closesAt()) return 'بعد نهاية التقديم، فلا يُقبل العرض';
    return at > this.now ? 'وقت الاستلام لا يكون في المستقبل' : '';
  });

  ngOnInit() {
    const bid = this.bid();
    this.form.reset({
      contractorId: bid?.contractorId ?? 0,
      // بعد انتهاء التقديم يكتب المستخدم وقت وصوله الفعلي
      receivedAt: bid ? bid.receivedAt.slice(0, 16) : this.latest() === this.now ? this.now : '',
      deliveredBy: bid?.deliveredBy ?? '',
      notes: bid?.notes ?? '',
    });
  }

  save() {
    if (this.saving() || !formReady(this.form, this.host) || this.outside()) return;
    const v = this.form.getRawValue();
    const bid = this.bid();
    const body = {
      tenderId: this.tender().id,
      contractorId: v.contractorId,
      receivedAt: v.receivedAt,
      deliveredBy: v.deliveredBy.trim() || null,
      notes: v.notes.trim() || null,
      rowVersion: bid?.rowVersion ?? null,
    };
    const call = bid ? this.service.update(bid.id, body) : this.service.create(body);
    trackRequest(call, this.saving, this.error, (saved) => {
      this.toast.success(bid ? 'حُفظ التعديل' : `سُجّل العرض رقم ${saved.sequence}`, 'save');
      this.saved.emit(saved);
    });
  }
}
