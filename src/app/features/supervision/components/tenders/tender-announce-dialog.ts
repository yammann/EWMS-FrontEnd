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
import { daysAr } from '@core/utils/arabic-count';
import { DAY_MS } from '@core/utils/format';
import { Alert } from '@shared/ui/alert';
import { DateInput } from '@shared/ui/date-input';
import { FormActions } from '@shared/ui/form-actions';
import { Modal } from '@shared/ui/modal';
import { ToastService } from '@shared/ui/toast.service';
import { trackRequest } from '@shared/ui/track-request';
import { SupervisionAccess } from '../../data-access/supervision-access';
import { SupervisionTendersService } from '../../data-access/supervision-tenders.service';
import { SupervisionTender } from '../../data-access/supervision.models';
import { formReady } from '../../utils/reveal-invalid';
import { hasDocuments } from '../../utils/tender-steps';

/** تسجيل الإعلان (أو طلب عروض الأسعار): مدة التقديم ومكانه. وبه يبدأ استلام العروض. */
@Component({
  selector: 'app-tender-announce-dialog',
  imports: [ReactiveFormsModule, Alert, DateInput, FormActions, Modal],
  styleUrls: [
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/form-sections.scss',
  ],
  template: `
    @let c = form.controls;
    <app-modal heading="تسجيل الإعلان" [subheading]="tender().title" [busy]="saving()" (closed)="closed.emit()">
      <form [formGroup]="form" (ngSubmit)="save()">
        <div class="modal-body form-stack">
          <app-alert [message]="error()" />
          <p class="hint">يبدأ به استلام العروض. بعده تُمدَّد نهاية التقديم بسبب، ولا تُقصَّر.</p>
          <div class="form-grid-2">
            <label class="form-field"><span class="form-label">رقم الإعلان <small class="hint">(اختياري)</small></span>
              <input autocomplete="off" formControlName="announcementNumber" maxlength="50" dir="auto"></label>
            <label class="form-field"><span class="form-label">مكان التقديم <small class="hint">(اختياري)</small></span>
              <input autocomplete="off" formControlName="receivingPlace" maxlength="300"></label>
            <label class="form-field"><span class="form-label">بداية التقديم</span>
              <app-date-input type="datetime-local" formControlName="opensAt" />
              @if (c.opensAt.touched && c.opensAt.invalid) { <small class="form-error">أدخل التاريخ والساعة</small> }</label>
            <label class="form-field"><span class="form-label">نهاية التقديم</span>
              <app-date-input type="datetime-local" formControlName="closesAt" [min]="value().opensAt" />
              @if (c.closesAt.touched && c.closesAt.invalid) { <small class="form-error">أدخل التاريخ والساعة</small> }
              @else if (backwards()) { <small class="form-error">نهاية التقديم بعد بدايته</small> }
              @else if (minDays()) { <small class="hint">أقل مدة بلا سبب: {{ daysAr(minDays()!) }}.</small> }</label>
          </div>
          @if (askReason()) {
            <label class="form-field"><span class="form-label">سبب تقصير المدة @if (minDays() === null) { <small class="hint">(إن كانت أقصر من المعتاد)</small> }</span>
              <textarea rows="2" formControlName="shortPeriodReason" maxlength="500"></textarea>
              @if (c.shortPeriodReason.touched && needsReason()) { <small class="form-error">المدة أقل من {{ daysAr(minDays()!) }}. مدّدها أو اكتب سبب تقصيرها.</small> }
              @else { <small class="hint">يظهر في تنبيهات العملية وفي سجلها.</small> }</label>
          }
        </div>
        <app-form-actions [busy]="saving()" label="تسجيل الإعلان" (dismissed)="closed.emit()" />
      </form>
    </app-modal>`,
})
export class TenderAnnounceDialog implements OnInit {
  private service = inject(SupervisionTendersService);
  private toast = inject(ToastService);
  private can = inject(SupervisionAccess).can;
  private host = inject<ElementRef<HTMLElement>>(ElementRef);

  tender = input.required<SupervisionTender>();
  saved = output<SupervisionTender>();
  closed = output<void>();
  daysAr = daysAr;

  saving = signal(false);
  error = signal('');
  form = inject(FormBuilder).nonNullable.group({
    announcementNumber: '',
    receivingPlace: '',
    opensAt: ['', Validators.required],
    closesAt: ['', Validators.required],
    shortPeriodReason: '',
  });
  value = toSignal(this.form.valueChanges, { initialValue: this.form.getRawValue() });

  /** أقل مدة إعلان في إعدادات الفرع؛ null = لا يقرؤها هذا المستخدم، ويقولها الخادم إن رفض */
  minDays = signal<number | null>(null);
  backwards = computed(() => {
    const { opensAt, closesAt } = this.value();
    return !!opensAt && !!closesAt && closesAt <= opensAt;
  });
  private short = computed(() => {
    const { opensAt, closesAt } = this.value();
    const min = this.minDays();
    if (!opensAt || !closesAt || !min || this.backwards()) return false;
    const day = (v: string) => Date.parse(v.slice(0, 10));
    return (day(closesAt) - day(opensAt)) / DAY_MS < min;
  });
  needsReason = computed(() => this.short() && !this.value().shortPeriodReason?.trim());
  askReason = computed(
    () => hasDocuments(this.tender().path) && (this.minDays() === null || this.short()),
  );

  ngOnInit() {
    const { projectId, path } = this.tender();
    if (hasDocuments(path) && (this.can().createTender || this.can().editTender))
      this.service.defaults(projectId, path).subscribe({
        next: (d) => this.minDays.set(d.minAnnouncementDays),
        error: () => this.minDays.set(null),
      });
  }

  save() {
    if (this.saving() || !formReady(this.form, this.host)) return;
    if (this.backwards() || this.needsReason()) return;
    const v = this.form.getRawValue();
    const text = (value: string) => value.trim() || null;
    const { id, rowVersion } = this.tender();
    const call = this.service.announce(id, {
      announcementNumber: text(v.announcementNumber),
      opensAt: v.opensAt,
      closesAt: v.closesAt,
      receivingPlace: text(v.receivingPlace),
      shortPeriodReason: this.askReason() ? text(v.shortPeriodReason) : null,
      rowVersion,
    });
    trackRequest(call, this.saving, this.error, (saved) => {
      this.toast.success('سُجّل الإعلان، وبدأ استلام العروض', 'save');
      this.saved.emit(saved);
    });
  }
}
