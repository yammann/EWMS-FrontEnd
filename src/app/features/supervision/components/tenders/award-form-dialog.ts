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
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { map, of, switchMap } from 'rxjs';
import { daysAr } from '@core/utils/arabic-count';
import { localDateInput } from '@core/utils/format';
import { integer } from '@core/utils/validators';
import { Alert } from '@shared/ui/alert';
import { DateInput } from '@shared/ui/date-input';
import { FormActions } from '@shared/ui/form-actions';
import { Modal } from '@shared/ui/modal';
import { SearchSelect, SelectOption } from '@shared/ui/search-select';
import { ToastService } from '@shared/ui/toast.service';
import { trackRequest } from '@shared/ui/track-request';
import {
  SupervisionTenderAwardsService,
  SupervisionTenderSessionsService,
  SupervisionTendersService,
} from '../../data-access/supervision-tenders.service';
import {
  SupervisionTender,
  SupervisionTenderAward,
  SupervisionTenderSession,
  TenderPhase,
} from '../../data-access/supervision.models';
import { formReady } from '../../utils/reveal-invalid';
import { AmountPipe } from '../../utils/supervision-format';
import { moneyValidators } from '../../utils/tender-form';
import { archivedSession, finalist } from '../../utils/tender-steps';

const MAX_DAYS = 3650;

/**
 * كتاب اعتماد الترسية: الفائز كما أوصى به محضر الجلسة المالية، أو غيره بسبب مكتوب، واحتياطه. القيمة سعر العرض، أو أقل منه
 * بالتفاوض.
 */
@Component({
  selector: 'app-award-form-dialog',
  imports: [
    ReactiveFormsModule,
    Alert,
    DateInput,
    FormActions,
    Modal,
    SearchSelect,
    SelectOption,
    AmountPipe,
  ],
  styleUrls: [
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/form-sections.scss',
  ],
  template: `
    @let c = form.controls;
    @let s = state();
    <app-modal size="lg" [heading]="award() ? 'تعديل كتاب الترسية' : 'كتاب اعتماد الترسية'" [subheading]="award()?.document?.number ?? tender()?.title ?? ''" [busy]="saving()" (closed)="closed.emit()">
      <form [formGroup]="form" (ngSubmit)="save()">
        <div class="modal-body form-stack">
          <app-alert [message]="loadError()" retryLabel="إعادة المحاولة" (retry)="load()" />
          <app-alert [message]="error()" />
          @if (loading()) { <p class="muted" role="status">جارٍ تحميل العروض ومحضر الجلسة المالية…</p> }
          @if (session(); as paper) {
            <p class="hint">محضر الجلسة المالية <span class="mono">{{ paper.document.number }}</span>: {{ paper.recommendedName ? 'أوصت اللجنة بالترسية على ' + paper.recommendedName + (s.gone ? '، وخرج عرضه من المنافسة.' : '.') : 'أوصت اللجنة بإعلان الفشل.' }}</p>
            <div class="form-grid-2">
              <label class="form-field full"><span class="form-label">الفائز</span>
                <app-select formControlName="bidId">
                  <option [ngValue]="0" disabled>اختر العرض الفائز…</option>
                  @for (b of finalists(); track b.id) { <option [ngValue]="b.id">{{ b.rank ? b.rank + '. ' : '' }}{{ b.contractorName }}، {{ b.price | amount:currency() }}{{ b.id === paper.recommendedBidId ? ' (الموصى به)' : '' }}</option> }
                </app-select>
                @if (c.bidId.touched && c.bidId.invalid) { <small class="form-error">اختر العرض الفائز</small> }</label>
              <label class="form-field full"><span class="form-label">الاحتياط <small class="hint">(اختياري)</small></span>
                <app-select formControlName="reserveBidId">
                  <option [ngValue]="0">بلا احتياط</option>
                  @for (b of finalists(); track b.id) { @if (b.id !== s.winner?.id) { <option [ngValue]="b.id">{{ b.rank ? b.rank + '. ' : '' }}{{ b.contractorName }}، {{ b.price | amount:currency() }}</option> } }
                </app-select>
                <small class="hint">يُرجع إليه إن انسحب الفائز.</small></label>
              <label class="form-field"><span class="form-label">قيمة الترسية</span>
                <input autocomplete="off" type="number" min="0" step="any" formControlName="value" [placeholder]="s.winner ? (s.winner.price | amount) : ''">
                @if (c.value.touched && c.value.invalid) { <small class="form-error">رقم أكبر من صفر، بمنزلتين على الأكثر</small> }
                @else if (s.above) { <small class="form-error">أكبر من سعر العرض ({{ s.winner!.price | amount:currency() }})</small> }
                @else { <small class="hint">فارغ = سعر العرض. وتُكتب إن خُفّضت بالتفاوض.</small> }</label>
              <label class="form-field"><span class="form-label">مدة التنفيذ بالأيام</span>
                <input autocomplete="off" type="number" min="1" step="1" formControlName="durationDays" [placeholder]="s.winner ? (s.winner.durationDays ?? maxDuration()) : ''">
                @if (c.durationDays.touched && c.durationDays.invalid) { <small class="form-error">عدد صحيح من 1 إلى 3650</small> }
                @else { <small class="hint">فارغ = مدة العرض. والمطلوب ألا تزيد على {{ daysAr(maxDuration()) }}.</small> }</label>
              <label class="form-field"><span class="form-label">تاريخ الكتاب</span>
                <app-date-input formControlName="documentDate" [min]="paper.heldAt.slice(0, 10)" [max]="today" />
                @if (c.documentDate.touched && c.documentDate.invalid) { <small class="form-error">أدخل تاريخ الكتاب</small> }</label>
              <label class="form-field"><span class="form-label">الرقم على الورقة <small class="hint">(اختياري)</small></span><input autocomplete="off" formControlName="paperNumber" maxlength="50" dir="auto"></label>
              <label class="form-field full"><span class="form-label">{{ s.other ? 'سبب اختيار غير الموصى به' : 'ملاحظات' }} @if (!s.other) { <small class="hint">(اختياري)</small> }</span>
                <textarea rows="3" formControlName="summary" maxlength="2000"></textarea>
                @if (s.other && c.summary.touched && !c.summary.value.trim()) { <small class="form-error">الفائز غير ما أوصى به المحضر. اكتب السبب.</small> }</label>
            </div>
          }
        </div>
        <app-form-actions [busy]="saving()" [disabled]="!session()" [label]="award() ? 'حفظ' : 'حفظ مسودة'" (dismissed)="closed.emit()" />
      </form>
    </app-modal>`,
})
export class AwardFormDialog implements OnInit {
  private service = inject(SupervisionTenderAwardsService);
  private sessions = inject(SupervisionTenderSessionsService);
  private tenders = inject(SupervisionTendersService);
  private toast = inject(ToastService);
  private host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** عند الإضافة */
  tender = input<SupervisionTender | null>(null);
  /** عند التعديل */
  award = input<SupervisionTenderAward | null>(null);
  saved = output<SupervisionTenderAward>();
  closed = output<void>();
  daysAr = daysAr;

  today = localDateInput();
  loading = signal(false);
  loadError = signal('');
  saving = signal(false);
  error = signal('');
  session = signal<SupervisionTenderSession | null>(null);
  private loaded = signal<SupervisionTender | null>(null);
  currency = computed(() => this.loaded()?.currency ?? null);
  maxDuration = computed(() => this.loaded()?.maxDurationDays ?? 0);
  finalists = computed(() => {
    const t = this.loaded();
    return (t?.bids ?? [])
      .filter((b) => b.price !== null && b.status === finalist(t!.path))
      .sort((a, b) => (a.rank ?? 0) - (b.rank ?? 0));
  });

  form = new FormGroup({
    bidId: new FormControl(0, { nonNullable: true, validators: Validators.min(1) }),
    reserveBidId: new FormControl(0, { nonNullable: true }),
    value: new FormControl<number | null>(null, moneyValidators),
    durationDays: new FormControl<number | null>(null, [
      Validators.min(1),
      Validators.max(MAX_DAYS),
      integer,
    ]),
    documentDate: new FormControl('', { nonNullable: true, validators: Validators.required }),
    paperNumber: new FormControl('', { nonNullable: true }),
    summary: new FormControl('', { nonNullable: true }),
  });
  private changes = toSignal(this.form.valueChanges);
  state = computed(() => {
    this.changes();
    const { bidId, value } = this.form.getRawValue();
    const winner = this.finalists().find((b) => b.id === bidId);
    const recommended = this.session()?.recommendedBidId;
    return {
      winner,
      other: !!winner && winner.id !== recommended,
      /** انسحب الموصى به أو استُبعد، فلا يُختار */
      gone: !!recommended && !this.finalists().some((b) => b.id === recommended),
      above: !!winner && value !== null && value > winner.price!,
    };
  });

  constructor() {
    const { bidId, reserveBidId } = this.form.controls;
    bidId.valueChanges.subscribe((id) => {
      if (id && reserveBidId.value === id) reserveBidId.setValue(0);
    });
  }

  ngOnInit() {
    this.load();
  }

  load() {
    const award = this.award();
    const tender = this.tender();
    const source = tender ? of(tender) : this.tenders.get(award!.document.tender!.id);
    const both = source.pipe(
      switchMap((t) => {
        const id =
          award?.sessionDocumentId ?? archivedSession(t, TenderPhase.Financial)?.documentId ?? 0;
        return this.sessions.get(id).pipe(map((session) => ({ tender: t, session })));
      }),
    );
    trackRequest(both, this.loading, this.loadError, ({ tender: t, session }) => {
      this.loaded.set(t);
      this.session.set(session);
      this.fill(session, award);
    });
  }

  private fill(session: SupervisionTenderSession, award: SupervisionTenderAward | null) {
    const known = (id: number | null) => this.finalists().find((b) => b.id === id)?.id ?? 0;
    this.form.reset(
      award
        ? {
            bidId: known(award.bidId),
            reserveBidId: known(award.reserveBidId),
            value: award.value === award.offerPrice ? null : award.value,
            durationDays: award.durationDays,
            documentDate: award.document.documentDate.slice(0, 10),
            paperNumber: award.document.paperNumber ?? '',
            summary: award.document.summary ?? '',
          }
        : { bidId: known(session.recommendedBidId), documentDate: this.today },
    );
  }

  save() {
    if (this.saving() || !formReady(this.form, this.host)) return;
    const { other, above } = this.state();
    const v = this.form.getRawValue();
    if (above) return;
    if (other && !v.summary.trim()) {
      this.form.controls.summary.markAsTouched();
      this.error.set('الفائز غير ما أوصى به المحضر. اكتب السبب قبل الحفظ.');
      return;
    }
    const award = this.award();
    const body = {
      tenderId: this.loaded()!.id,
      paperNumber: v.paperNumber.trim() || null,
      documentDate: v.documentDate,
      summary: v.summary.trim() || null,
      bidId: v.bidId,
      reserveBidId: v.reserveBidId || null,
      value: v.value,
      durationDays: v.durationDays,
      rowVersion: award?.document.rowVersion ?? null,
    };
    const call = award ? this.service.update(award.document.id, body) : this.service.create(body);
    trackRequest(call, this.saving, this.error, (saved) => {
      this.toast.success(
        award ? 'حُفظ التعديل' : `أُضيف كتاب الترسية ${saved.document.number}`,
        'save',
      );
      this.saved.emit(saved);
    });
  }
}
