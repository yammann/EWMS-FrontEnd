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
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { localDateInput } from '@core/utils/format';
import { maxDecimals } from '@core/utils/validators';
import { Alert } from '@shared/ui/alert';
import { DateInput } from '@shared/ui/date-input';
import { FormActions } from '@shared/ui/form-actions';
import { Modal } from '@shared/ui/modal';
import { SearchSelect, SelectOption } from '@shared/ui/search-select';
import { ToastService } from '@shared/ui/toast.service';
import { trackRequest } from '@shared/ui/track-request';
import { SupervisionContractsService } from '../../data-access/supervision-contracts.service';
import { SupervisionLookupsService } from '../../data-access/supervision-lookups.service';
import {
  Currency,
  GuaranteeForm,
  GuaranteeKind,
  SupervisionContract,
  SupervisionGuarantee,
} from '../../data-access/supervision.models';
import { formReady } from '../../utils/reveal-invalid';
import { AmountPipe } from '../../utils/supervision-format';

/** عرض وتأمينه الأولي: المطلوب في عمليته والمحجوز منه بعملتها */
export interface GuaranteeBid {
  id: number;
  contractorName: string;
  currency: number;
  required: number;
  held: number;
  exempt: boolean;
  canAdd: boolean;
}

/** تأمين عقد، أو تأمين أولي لعرض: كفالة مصرفية أو شيك أو نقد أو إعفاء. التمديد من النموذج نفسه بتغيير تاريخ الانتهاء. */
@Component({
  selector: 'app-guarantee-form-dialog',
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
    <app-modal [heading]="guarantee() ? 'تعديل التأمين أو تمديده' : 'إضافة تأمين'" [subheading]="subheading()" [busy]="saving()" (closed)="closed.emit()">
      <form [formGroup]="form" (ngSubmit)="save()">
        <div class="modal-body form-stack">
          <app-alert [message]="error()" />
          @if (contract(); as c) {
            @if (!guarantee() && missing()) { <p class="context">المطلوب من التأمين النهائي {{ c.finalGuaranteeRequired | amount:c.currency }}، والمحجوز {{ c.finalGuaranteeHeld | amount:c.currency }}.</p> }
          } @else if (bid(); as b) {
            @if (missing()) { <p class="context">المطلوب من التأمين الأولي {{ b.required | amount:b.currency }}، والمحجوز {{ b.held | amount:b.currency }}.</p> }
          }
          <div class="form-grid-2">
            @if (!forBid()) {
              <label class="form-field"><span class="form-label">النوع</span>
                <app-select formControlName="kind">@for (k of kinds(); track k.value) { <option [ngValue]="k.value">{{ k.name }}</option> }</app-select></label>
            }
            <label class="form-field"><span class="form-label">الشكل</span>
              <app-select formControlName="form">@for (f of forms(); track f.value) { <option [ngValue]="f.value">{{ f.name }}</option> }</app-select></label>
            @if (!exempt()) {
              <label class="form-field"><span class="form-label">المبلغ</span>
                <input autocomplete="off" type="number" min="0" step="any" formControlName="amount">
                @if (shown('amount')) { <small class="form-error">مبلغ أكبر من صفر، بمنزلتين على الأكثر</small> }</label>
              <label class="form-field"><span class="form-label">العملة</span>
                <app-select formControlName="currency">@for (x of currencies(); track x.value) { <option [ngValue]="x.value">{{ x.name }}</option> }</app-select></label>
            } @else { <p class="hint full">إعفاء جهات القطاع العام: بلا مبلغ، ويكتفي به {{ forBid() ? 'العرض' : 'العقد' }} عن تأمينه.</p> }
            @if (fromBank()) {
              <label class="form-field full"><span class="form-label">المصرف</span>
                <input autocomplete="off" formControlName="bankName" maxlength="150">
                @if (shown('bankName')) { <small class="form-error">اكتب اسم المصرف</small> }</label>
            }
            <label class="form-field full"><span class="form-label">{{ exempt() ? 'رقم كتاب الإعفاء' : 'رقم الكفالة أو الإيصال' }}</span><input autocomplete="off" formControlName="number" maxlength="50" dir="auto"></label>
            <label class="form-field"><span class="form-label">تاريخ الإصدار</span>
              <app-date-input formControlName="issueDate" [max]="today" />
              @if (shown('issueDate')) { <small class="form-error">أدخل تاريخ الإصدار</small> }</label>
            <label class="form-field"><span class="form-label">تاريخ الانتهاء</span>
              <app-date-input formControlName="expiryDate" [min]="form.controls.issueDate.value" />
              <small class="hint">فارغ = سارٍ حتى يُعاد، وبلا تنبيه.</small></label>
          </div>
        </div>
        <app-form-actions [busy]="saving()" (dismissed)="closed.emit()" />
      </form>
    </app-modal>`,
})
export class GuaranteeFormDialog implements OnInit {
  private service = inject(SupervisionContractsService);
  private lookups = inject(SupervisionLookupsService);
  private toast = inject(ToastService);
  private host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** عند الإضافة، أحدهما */
  contract = input<SupervisionContract | null>(null);
  bid = input<GuaranteeBid | null>(null);
  /** null = إضافة */
  guarantee = input<SupervisionGuarantee | null>(null);
  saved = output<SupervisionGuarantee>();
  closed = output<void>();

  /** تأمين العرض أولي دائماً */
  forBid = computed(() => !!(this.bid() || this.guarantee()?.bidId));
  subheading = computed(() => {
    const g = this.guarantee();
    if (g) return g.contractTitle ?? g.contractorName;
    return this.contract()?.title ?? this.bid()?.contractorName ?? '';
  });
  kinds = this.lookups.enum('guaranteeKind');
  forms = this.lookups.enum('guaranteeForm');
  currencies = this.lookups.enum('currency');
  today = localDateInput();
  saving = signal(false);
  error = signal('');
  exempt = signal(false);
  fromBank = signal(true);

  form = inject(FormBuilder).group({
    kind: [GuaranteeKind.Final as number],
    form: [GuaranteeForm.Bank as number],
    number: [''],
    bankName: [''],
    amount: [null as number | null],
    currency: [Currency.Usd as number],
    issueDate: ['', Validators.required],
    expiryDate: [''],
  });

  constructor() {
    this.form.controls.form.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe((form) => this.applyForm(form));
  }

  ngOnInit() {
    const g = this.guarantee();
    if (g)
      this.form.reset({
        kind: g.kind,
        form: g.form,
        number: g.number ?? '',
        bankName: g.bankName ?? '',
        amount: g.amount,
        currency: g.currency,
        issueDate: g.issueDate.slice(0, 10),
        expiryDate: g.expiryDate?.slice(0, 10) ?? '',
      });
    else
      this.form.controls.currency.reset(
        this.contract()?.currency ?? this.bid()?.currency ?? Currency.Usd,
      );
    this.applyForm(this.form.controls.form.value);
    if (!g) this.form.controls.amount.reset(this.missing() || null);
  }

  /** ما ينقص التأمين المطلوب: النهائي للعقد، أو الأولي للعرض */
  missing() {
    const [bid, c] = [this.bid(), this.contract()];
    const [required, held] = bid
      ? [bid.required, bid.held]
      : [c?.finalGuaranteeRequired ?? 0, c?.finalGuaranteeHeld ?? 0];
    return Math.max(0, Math.round((required - held) * 100) / 100);
  }

  shown(name: 'amount' | 'bankName' | 'issueDate') {
    const control = this.form.controls[name];
    return control.touched && control.invalid;
  }

  save() {
    if (this.saving() || !formReady(this.form, this.host)) return;
    const v = this.form.getRawValue();
    const g = this.guarantee();
    const body = {
      contractId: g ? g.contractId : (this.contract()?.id ?? null),
      bidId: g ? g.bidId : (this.bid()?.id ?? null),
      kind: this.forBid() ? GuaranteeKind.Initial : v.kind!,
      form: v.form!,
      number: v.number?.trim() || null,
      bankName: this.fromBank() ? v.bankName!.trim() : null,
      amount: this.exempt() ? 0 : v.amount!,
      currency: v.currency!,
      issueDate: v.issueDate!,
      expiryDate: v.expiryDate || null,
      rowVersion: g?.rowVersion ?? null,
    };
    const call = g ? this.service.updateGuarantee(g.id, body) : this.service.createGuarantee(body);
    trackRequest(call, this.saving, this.error, (saved) => {
      this.toast.success(g ? 'حُفظ التعديل' : 'أُضيف التأمين', 'save');
      this.saved.emit(saved);
    });
  }

  private applyForm(form: number | null) {
    const { amount, bankName } = this.form.controls;
    this.exempt.set(form === GuaranteeForm.Exemption);
    this.fromBank.set(form === GuaranteeForm.Bank || form === GuaranteeForm.Cheque);
    amount.setValidators(
      this.exempt() ? [] : [Validators.required, Validators.min(0.01), maxDecimals(2)],
    );
    bankName.setValidators(this.fromBank() ? [Validators.required, Validators.pattern(/\S/)] : []);
    amount.updateValueAndValidity();
    bankName.updateValueAndValidity();
  }
}
