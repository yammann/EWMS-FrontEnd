import { Component, ElementRef, OnInit, inject, input, output, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { localDateInput } from '@core/utils/format';
import { maxDecimals } from '@core/utils/validators';
import { Alert } from '@shared/ui/alert';
import { DateInput } from '@shared/ui/date-input';
import { FormActions } from '@shared/ui/form-actions';
import { Modal } from '@shared/ui/modal';
import { SearchSelect } from '@shared/ui/search-select';
import { ToastService } from '@shared/ui/toast.service';
import { trackRequest } from '@shared/ui/track-request';
import { SupervisionPriceMatchesService } from '../../data-access/supervision-acceptances.service';
import { SupervisionAccess } from '../../data-access/supervision-access';
import { SupervisionReportsService } from '../../data-access/supervision-reports.service';
import {
  DocumentKind,
  DocumentStatus,
  SupervisionPriceMatch,
} from '../../data-access/supervision.models';
import { ContractPicker, ContractRef, contractLabel } from '../../utils/contract-picker';
import { quantityReportSearch } from '../../utils/quantity-report-search';
import { formReady } from '../../utils/reveal-invalid';

/** بيانات مطابقة الكميات والكشوف PC_04_01 ومراجعها. كميات الكشوف تُدخل بعدها في شبكتها أو من Excel. */
@Component({
  selector: 'app-price-match-form-dialog',
  imports: [ReactiveFormsModule, Alert, DateInput, FormActions, Modal, SearchSelect],
  templateUrl: './price-match-form-dialog.html',
  styleUrls: [
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/form-sections.scss',
  ],
})
export class PriceMatchFormDialog implements OnInit {
  private service = inject(SupervisionPriceMatchesService);
  private toast = inject(ToastService);
  private host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** null = مطابقة جديدة */
  match = input<SupervisionPriceMatch | null>(null);
  contract = input<ContractRef | null>(null);
  saved = output<SupervisionPriceMatch>();
  closed = output<void>();

  can = inject(SupervisionAccess).can;
  contractLabel = contractLabel;
  today = localDateInput();
  contracts = new ContractPicker(
    () => null,
    () => DocumentKind.PriceMatch,
  );
  saving = signal(false);
  error = signal('');
  form = new FormGroup({
    contractId: new FormControl(0, { nonNullable: true, validators: Validators.min(1) }),
    paperNumber: new FormControl('', { nonNullable: true }),
    documentDate: new FormControl('', { nonNullable: true, validators: Validators.required }),
    /** null = يختاره الخادم للجديدة: آخر حصر فعلي مؤرشف وإلا آخر محضر */
    quantityReportId: new FormControl<number | null>(null),
    statementsCount: new FormControl<number | null>(null, [
      Validators.required,
      Validators.min(0),
      Validators.max(1000),
      maxDecimals(0),
    ]),
    finalStatementNumber: new FormControl('', { nonNullable: true }),
    finalStatementDate: new FormControl('', { nonNullable: true }),
    summary: new FormControl('', { nonNullable: true }),
  });
  /** ما يُطابَق عليه: محاضر العقد المؤرشفة وحدها */
  findReports = quantityReportSearch(
    inject(SupervisionReportsService),
    () => this.form.controls.contractId.value,
    DocumentStatus.Archived,
  );

  ngOnInit() {
    const m = this.match();
    if (!m) {
      this.form.controls.contractId.reset(this.contract()?.id ?? 0);
      return;
    }
    const d = m.document;
    this.form.reset({
      contractId: d.contract!.id,
      paperNumber: d.paperNumber ?? '',
      documentDate: d.documentDate.slice(0, 10),
      quantityReportId: m.quantityReportId,
      statementsCount: m.statementsCount,
      finalStatementNumber: m.finalStatementNumber ?? '',
      finalStatementDate: m.finalStatementDate?.slice(0, 10) ?? '',
      summary: d.summary ?? '',
    });
  }

  /** المحضر المختار يخص العقد السابق */
  contractPicked() {
    this.form.controls.quantityReportId.setValue(null);
  }

  shown(name: 'contractId' | 'documentDate' | 'statementsCount') {
    const control = this.form.controls[name];
    return control.touched && control.invalid;
  }

  save() {
    if (this.saving() || !formReady(this.form, this.host)) return;
    const m = this.match();
    const v = this.form.getRawValue();
    const text = (value: string) => value.trim() || null;
    const body = {
      contractId: v.contractId,
      paperNumber: text(v.paperNumber),
      documentDate: v.documentDate,
      quantityReportId: v.quantityReportId,
      statementsCount: v.statementsCount!,
      finalStatementNumber: text(v.finalStatementNumber),
      finalStatementDate: v.finalStatementDate || null,
      summary: text(v.summary),
      lines: null,
      rowVersion: m?.document.rowVersion ?? null,
    };
    const call = m ? this.service.update(m.document.id, body) : this.service.create(body);
    trackRequest(call, this.saving, this.error, (saved) => {
      this.toast.success(m ? 'حُفظ التعديل' : `أُضيفت المطابقة ${saved.document.number}`, 'save');
      this.saved.emit(saved);
    });
  }
}
