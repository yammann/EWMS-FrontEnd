import { Component, ElementRef, OnInit, inject, input, output, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { localDateInput } from '@core/utils/format';
import { Alert } from '@shared/ui/alert';
import { DateInput } from '@shared/ui/date-input';
import { FormActions } from '@shared/ui/form-actions';
import { Modal } from '@shared/ui/modal';
import { SearchSelect, SelectOption } from '@shared/ui/search-select';
import { ToastService } from '@shared/ui/toast.service';
import { trackRequest } from '@shared/ui/track-request';
import { SupervisionWarningsService } from '../../data-access/supervision-changes.service';
import { SupervisionLookupsService } from '../../data-access/supervision-lookups.service';
import { DocumentKind, SupervisionWarning } from '../../data-access/supervision.models';
import { ContractPicker, ContractRef, contractLabel } from '../../utils/contract-picker';
import { formReady } from '../../utils/reveal-invalid';

@Component({
  selector: 'app-warning-form-dialog',
  imports: [ReactiveFormsModule, Alert, DateInput, FormActions, Modal, SearchSelect, SelectOption],
  templateUrl: './warning-form-dialog.html',
  styleUrls: [
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/form-sections.scss',
  ],
})
export class WarningFormDialog implements OnInit {
  private service = inject(SupervisionWarningsService);
  private toast = inject(ToastService);
  private host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** null = إنذار جديد */
  warning = input<SupervisionWarning | null>(null);
  contract = input<ContractRef | null>(null);
  /** المخالفة التي اقترحها النظام */
  presetReason = input(0);
  saved = output<SupervisionWarning>();
  closed = output<void>();

  reasons = inject(SupervisionLookupsService).enum('warningReason');
  contractLabel = contractLabel;
  today = localDateInput();
  contracts = new ContractPicker(
    () => null,
    () => DocumentKind.ContractorWarning,
  );
  saving = signal(false);
  error = signal('');
  form = new FormGroup({
    contractId: new FormControl(0, { nonNullable: true, validators: Validators.min(1) }),
    documentDate: new FormControl('', { nonNullable: true, validators: Validators.required }),
    paperNumber: new FormControl('', { nonNullable: true }),
    reason: new FormControl(0, { nonNullable: true, validators: Validators.min(1) }),
    requiredAction: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.pattern(/\S/)],
    }),
    deadline: new FormControl('', { nonNullable: true, validators: Validators.required }),
    summary: new FormControl('', { nonNullable: true }),
  });

  ngOnInit() {
    const w = this.warning();
    const d = w?.document;
    this.form.reset({
      contractId: d?.contract?.id ?? this.contract()?.id ?? 0,
      documentDate: d?.documentDate.slice(0, 10) ?? this.today,
      paperNumber: d?.paperNumber ?? '',
      reason: w?.reason ?? this.presetReason(),
      requiredAction: w?.requiredAction ?? '',
      deadline: w?.deadline.slice(0, 10) ?? '',
      summary: d?.summary ?? '',
    });
  }

  shown(name: 'contractId' | 'documentDate' | 'reason' | 'requiredAction' | 'deadline') {
    const control = this.form.controls[name];
    return control.touched && control.invalid;
  }

  save() {
    if (this.saving() || !formReady(this.form, this.host)) return;
    const w = this.warning();
    const v = this.form.getRawValue();
    const body = {
      ...v,
      paperNumber: v.paperNumber.trim() || null,
      requiredAction: v.requiredAction.trim(),
      summary: v.summary.trim() || null,
      rowVersion: w?.document.rowVersion ?? null,
    };
    const call = w ? this.service.update(w.document.id, body) : this.service.create(body);
    trackRequest(call, this.saving, this.error, (saved) => {
      this.toast.success(w ? 'حُفظ التعديل' : `أُضيف الإنذار ${saved.document.number}`, 'save');
      this.saved.emit(saved);
    });
  }
}
