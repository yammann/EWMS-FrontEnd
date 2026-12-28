import { Component, ElementRef, OnInit, inject, input, output, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { localDateInput } from '@core/utils/format';
import { Alert } from '@shared/ui/alert';
import { DateInput } from '@shared/ui/date-input';
import { FormActions } from '@shared/ui/form-actions';
import { Modal } from '@shared/ui/modal';
import { SearchSelect } from '@shared/ui/search-select';
import { ToastService } from '@shared/ui/toast.service';
import { trackRequest } from '@shared/ui/track-request';
import { SupervisionHandoversService } from '../../data-access/supervision-acceptances.service';
import { DocumentKind, SupervisionInvestmentHandover } from '../../data-access/supervision.models';
import { ContractPicker, ContractRef, contractLabel } from '../../utils/contract-picker';
import { formReady } from '../../utils/reveal-invalid';

/** محضر تسليم أعمال للاستثمار PC_05: الأعمال وحالتها، ومن سلّمها ومن استلمها (يوقّعان على الورق) */
@Component({
  selector: 'app-handover-form-dialog',
  imports: [ReactiveFormsModule, Alert, DateInput, FormActions, Modal, SearchSelect],
  templateUrl: './handover-form-dialog.html',
  styleUrls: [
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/form-sections.scss',
    '../../styles/pill-choices.scss',
  ],
})
export class HandoverFormDialog implements OnInit {
  private service = inject(SupervisionHandoversService);
  private toast = inject(ToastService);
  private host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** null = محضر جديد */
  record = input<SupervisionInvestmentHandover | null>(null);
  contract = input<ContractRef | null>(null);
  saved = output<SupervisionInvestmentHandover>();
  closed = output<void>();

  contractLabel = contractLabel;
  today = localDateInput();
  contracts = new ContractPicker(
    () => null,
    () => DocumentKind.InvestmentHandover,
  );
  saving = signal(false);
  error = signal('');
  form = new FormGroup({
    contractId: new FormControl(0, { nonNullable: true, validators: Validators.min(1) }),
    paperNumber: new FormControl('', { nonNullable: true }),
    documentDate: new FormControl('', { nonNullable: true, validators: Validators.required }),
    isFinal: new FormControl<boolean | null>(null, Validators.required),
    works: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.pattern(/\S/)],
    }),
    condition: new FormControl('', { nonNullable: true }),
    delivererName: new FormControl('', { nonNullable: true }),
    delivererTitle: new FormControl('', { nonNullable: true }),
    receiverName: new FormControl('', { nonNullable: true }),
    receiverTitle: new FormControl('', { nonNullable: true }),
    summary: new FormControl('', { nonNullable: true }),
  });

  ngOnInit() {
    const r = this.record();
    if (!r) {
      this.form.controls.contractId.reset(this.contract()?.id ?? 0);
      return;
    }
    const d = r.document;
    this.form.reset({
      contractId: d.contract!.id,
      paperNumber: d.paperNumber ?? '',
      documentDate: d.documentDate.slice(0, 10),
      isFinal: r.isFinal,
      works: r.works,
      condition: r.condition ?? '',
      delivererName: r.delivererName ?? '',
      delivererTitle: r.delivererTitle ?? '',
      receiverName: r.receiverName ?? '',
      receiverTitle: r.receiverTitle ?? '',
      summary: d.summary ?? '',
    });
  }

  shown(name: 'contractId' | 'documentDate' | 'isFinal' | 'works') {
    const control = this.form.controls[name];
    return control.touched && control.invalid;
  }

  save() {
    if (this.saving() || !formReady(this.form, this.host)) return;
    const r = this.record();
    const v = this.form.getRawValue();
    const text = (value: string) => value.trim() || null;
    const body = {
      contractId: v.contractId,
      paperNumber: text(v.paperNumber),
      documentDate: v.documentDate,
      summary: text(v.summary),
      isFinal: v.isFinal!,
      works: v.works.trim(),
      condition: text(v.condition),
      delivererName: text(v.delivererName),
      delivererTitle: text(v.delivererTitle),
      receiverName: text(v.receiverName),
      receiverTitle: text(v.receiverTitle),
      rowVersion: r?.document.rowVersion ?? null,
    };
    const call = r ? this.service.update(r.document.id, body) : this.service.create(body);
    trackRequest(call, this.saving, this.error, (saved) => {
      this.toast.success(r ? 'حُفظ التعديل' : `أُضيف المحضر ${saved.document.number}`, 'save');
      this.saved.emit(saved);
    });
  }
}
