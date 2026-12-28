import { Component, ElementRef, OnInit, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { debounceTime } from 'rxjs';
import { localDateInput } from '@core/utils/format';
import { maxDecimals } from '@core/utils/validators';
import { Alert } from '@shared/ui/alert';
import { DateInput } from '@shared/ui/date-input';
import { FormActions } from '@shared/ui/form-actions';
import { Modal } from '@shared/ui/modal';
import { SearchSelect } from '@shared/ui/search-select';
import { ToastService } from '@shared/ui/toast.service';
import { latestRequest, trackRequest } from '@shared/ui/track-request';
import { SupervisionPenaltiesService } from '../../data-access/supervision-acceptances.service';
import {
  ContractStatus,
  DocumentKind,
  SupervisionPenalty,
  SupervisionPenaltyCalculation,
} from '../../data-access/supervision.models';
import { ContractPicker, ContractRef, contractLabel } from '../../utils/contract-picker';
import { formReady } from '../../utils/reveal-invalid';
import { PenaltyCalculation } from './penalty-calculation';

/**
 * كتاب غرامة التأخير: يُكتب ما لا يعرفه النظام (الأيام المبررة ومجموع الكشوف)، والأيام والنسبة والمبلغ يحسبها الخادم
 * أثناء الكتابة. عقد مفسوخ لم يُسجَّل انتهاء أعماله يُكتب له آخر يوم في التأخير.
 */
@Component({
  selector: 'app-penalty-form-dialog',
  imports: [
    ReactiveFormsModule,
    Alert,
    DateInput,
    FormActions,
    Modal,
    SearchSelect,
    PenaltyCalculation,
  ],
  templateUrl: './penalty-form-dialog.html',
  styleUrls: [
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/form-sections.scss',
  ],
  styles: [`.stale { opacity: .55; }`],
})
export class PenaltyFormDialog implements OnInit {
  private service = inject(SupervisionPenaltiesService);
  private toast = inject(ToastService);
  private host = inject<ElementRef<HTMLElement>>(ElementRef);
  private latest = latestRequest();

  /** null = كتاب جديد */
  penalty = input<SupervisionPenalty | null>(null);
  contract = input<ContractRef | null>(null);
  saved = output<SupervisionPenalty>();
  closed = output<void>();

  contractLabel = contractLabel;
  today = localDateInput();
  contracts = new ContractPicker(
    () => null,
    () => DocumentKind.Penalty,
  );
  /** مفسوخ بلا انتهاء مسجَّل: آخر يوم في التأخير يُكتب هنا */
  needsEnd = signal(false);
  calculation = signal<SupervisionPenaltyCalculation | null>(null);
  calculating = signal(false);
  /** لماذا لا غرامة على هذه الأرقام (لم يتأخر، كل أيامه مبررة…) */
  problem = signal('');
  saving = signal(false);
  error = signal('');
  form = new FormGroup({
    contractId: new FormControl(0, { nonNullable: true, validators: Validators.min(1) }),
    paperNumber: new FormControl('', { nonNullable: true }),
    documentDate: new FormControl('', { nonNullable: true, validators: Validators.required }),
    delayTo: new FormControl('', { nonNullable: true }),
    justifiedDays: new FormControl<number | null>(0, [
      Validators.required,
      Validators.min(0),
      Validators.max(10_000),
      maxDecimals(0),
    ]),
    statementsTotal: new FormControl<number | null>(null, [
      Validators.min(0.01),
      Validators.max(999_999_999_999),
      maxDecimals(2),
    ]),
    summary: new FormControl('', { nonNullable: true }),
  });

  constructor() {
    const c = this.form.controls;
    c.contractId.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe((id) => this.setContract(this.contracts.find(id)));
    this.form.valueChanges
      .pipe(debounceTime(300), takeUntilDestroyed())
      .subscribe(() => this.calculate());
  }

  ngOnInit() {
    const p = this.penalty();
    const contract = p?.document.contract ?? this.contract();
    this.form.reset(
      {
        contractId: contract?.id ?? 0,
        paperNumber: p?.document.paperNumber ?? '',
        documentDate: p?.document.documentDate.slice(0, 10) ?? '',
        delayTo: p?.delayTo.slice(0, 10) ?? '',
        justifiedDays: p?.justifiedDays ?? 0,
        statementsTotal: p?.statementsTotal ?? null,
        summary: p?.document.summary ?? '',
      },
      { emitEvent: false },
    );
    this.setContract(contract);
    if (p) this.calculation.set(p);
    else this.calculate();
  }

  shown(name: 'contractId' | 'documentDate' | 'delayTo' | 'justifiedDays' | 'statementsTotal') {
    const control = this.form.controls[name];
    return control.touched && control.invalid;
  }

  save() {
    if (this.saving() || !formReady(this.form, this.host)) return;
    const p = this.penalty();
    const v = this.form.getRawValue();
    const body = {
      ...this.terms(),
      paperNumber: v.paperNumber.trim() || null,
      documentDate: v.documentDate,
      summary: v.summary.trim() || null,
      rowVersion: p?.document.rowVersion ?? null,
    };
    const call = p ? this.service.update(p.document.id, body) : this.service.create(body);
    trackRequest(call, this.saving, this.error, (saved) => {
      this.toast.success(p ? 'حُفظ التعديل' : `أُضيف كتاب الغرامة ${saved.document.number}`, 'save');
      this.saved.emit(saved);
    });
  }

  private setContract(contract: ContractRef | null) {
    const { delayTo } = this.form.controls;
    this.needsEnd.set(contract?.status === ContractStatus.Terminated && !contract.actualEndDate);
    delayTo.setValidators(this.needsEnd() ? Validators.required : null);
    delayTo.updateValueAndValidity({ emitEvent: false });
  }

  private terms() {
    const v = this.form.getRawValue();
    return {
      contractId: v.contractId,
      justifiedDays: v.justifiedDays ?? 0,
      statementsTotal: v.statementsTotal,
      delayTo: this.needsEnd() ? v.delayTo : null,
    };
  }

  /** ما يغيّر الحساب وحده، وحين يصح كله */
  private asked = '';
  private calculate() {
    const c = this.form.controls;
    if ([c.contractId, c.delayTo, c.justifiedDays, c.statementsTotal].some((x) => x.invalid))
      return;
    const terms = this.terms();
    const key = JSON.stringify(terms);
    if (key === this.asked) return;
    this.asked = key;
    this.latest(this.service.calculate(terms), this.calculating, this.problem, (result) =>
      this.calculation.set(result),
    );
  }
}
