import { Component, ElementRef, OnInit, inject, input, output, signal } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { isValidPhone, normalizePhone } from '@core/utils/phone';
import { maxDecimals } from '@core/utils/validators';
import { Alert } from '@shared/ui/alert';
import { DateInput } from '@shared/ui/date-input';
import { FormActions } from '@shared/ui/form-actions';
import { Modal } from '@shared/ui/modal';
import { SearchSelect, SelectOption } from '@shared/ui/search-select';
import { ToastService } from '@shared/ui/toast.service';
import { trackRequest } from '@shared/ui/track-request';
import { SupervisionContractorsService } from '../../data-access/supervision-contractors.service';
import { SupervisionLookupsService } from '../../data-access/supervision-lookups.service';
import { SupervisionContractor } from '../../data-access/supervision.models';
import { formReady } from '../../utils/reveal-invalid';

const phone = (c: AbstractControl<string>) => (isValidPhone(c.value) ? null : { phone: true });
/** نص اختياري: الفارغ يُرسل null */
const text = (value: string) => value.trim() || null;

/** بيانات المقاول أو الاستشاري أو المزوّد. حالته (إيقاف، حرمان) تتغيّر بنافذتها وحدها. */
@Component({
  selector: 'app-contractor-form-dialog',
  imports: [ReactiveFormsModule, Alert, DateInput, FormActions, Modal, SearchSelect, SelectOption],
  templateUrl: './contractor-form-dialog.html',
  styleUrls: [
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/form-sections.scss',
  ],
})
export class ContractorFormDialog implements OnInit {
  private service = inject(SupervisionContractorsService);
  private toast = inject(ToastService);
  private host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** null = إضافة */
  contractor = input<SupervisionContractor | null>(null);
  saved = output<SupervisionContractor>();
  closed = output<void>();

  kinds = inject(SupervisionLookupsService).enum('contractorKind');
  saving = signal(false);
  error = signal('');

  form = inject(FormBuilder).nonNullable.group({
    kind: [0, Validators.min(1)],
    name: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(200)]],
    companyName: ['', Validators.maxLength(200)],
    nationalId: ['', [Validators.maxLength(20), Validators.pattern(/^\s*[A-Za-z0-9]*\s*$/)]],
    phone: ['', phone],
    address: ['', Validators.maxLength(300)],
    specialty: ['', Validators.maxLength(200)],
    commercialRegister: ['', Validators.maxLength(50)],
    commercialRegisterExpiry: [''],
    unionMembership: ['', Validators.maxLength(50)],
    unionMembershipExpiry: [''],
    financialCapacityUsd: [null as number | null, [Validators.min(0), maxDecimals(2)]],
    notes: ['', Validators.maxLength(1000)],
  });

  ngOnInit() {
    const c = this.contractor();
    if (!c) return;
    this.form.reset({
      kind: c.kind,
      name: c.name,
      companyName: c.companyName ?? '',
      nationalId: c.nationalId ?? '',
      phone: c.phone ?? '',
      address: c.address ?? '',
      specialty: c.specialty ?? '',
      commercialRegister: c.commercialRegister ?? '',
      commercialRegisterExpiry: c.commercialRegisterExpiry?.slice(0, 10) ?? '',
      unionMembership: c.unionMembership ?? '',
      unionMembershipExpiry: c.unionMembershipExpiry?.slice(0, 10) ?? '',
      financialCapacityUsd: c.financialCapacityUsd,
      notes: c.notes ?? '',
    });
  }

  invalid(name: keyof typeof this.form.controls) {
    const control = this.form.controls[name];
    return control.touched && control.invalid;
  }

  save() {
    if (this.saving() || !formReady(this.form, this.host)) return;
    const v = this.form.getRawValue();
    const current = this.contractor();
    const body = {
      kind: v.kind,
      name: v.name.trim(),
      companyName: text(v.companyName),
      nationalId: text(v.nationalId),
      phone: normalizePhone(v.phone) || null,
      address: text(v.address),
      specialty: text(v.specialty),
      commercialRegister: text(v.commercialRegister),
      commercialRegisterExpiry: v.commercialRegisterExpiry || null,
      unionMembership: text(v.unionMembership),
      unionMembershipExpiry: v.unionMembershipExpiry || null,
      financialCapacityUsd: v.financialCapacityUsd,
      notes: text(v.notes),
      rowVersion: current?.rowVersion ?? null,
    };
    const call = current ? this.service.update(current.id, body) : this.service.create(body);
    trackRequest(call, this.saving, this.error, (saved) => {
      this.toast.success(current ? 'حُفظ التعديل' : `أُضيف ${saved.name}`, 'save');
      this.saved.emit(saved);
    });
  }
}
