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
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { map, merge } from 'rxjs';
import { monthsAr } from '@core/utils/arabic-count';
import { dayText, localDateInput } from '@core/utils/format';
import { Alert } from '@shared/ui/alert';
import { DateInput } from '@shared/ui/date-input';
import { FormActions } from '@shared/ui/form-actions';
import { Modal } from '@shared/ui/modal';
import { SearchSelect, SelectOption, SelectSearch } from '@shared/ui/search-select';
import { ToastService } from '@shared/ui/toast.service';
import { trackRequest } from '@shared/ui/track-request';
import { SupervisionAcceptancesService } from '../../data-access/supervision-acceptances.service';
import { SupervisionAccess } from '../../data-access/supervision-access';
import { SupervisionDocumentsService } from '../../data-access/supervision-documents.service';
import { SupervisionLookupsService } from '../../data-access/supervision-lookups.service';
import {
  AcceptanceResult,
  DocumentKind,
  SupervisionAcceptance,
} from '../../data-access/supervision.models';
import { addMonths } from '../../utils/add-months';
import { ContractPicker, ContractRef, contractLabel } from '../../utils/contract-picker';
import { ACCEPTANCE_KINDS, takesKind } from '../../utils/document-kinds';
import { formReady } from '../../utils/reveal-invalid';

/**
 * محضر الاستلام المؤقت PC_01_02 أو النهائي PC_06_02: كشف اللجنة وقرارها. المؤقت المقبول يبدأ به الضمان، وتُقترح نهايته من
 * يوم الكشف ومدته في العقد. أعضاء لجنته من قرار تشكيلها، وهم من يوقّعه.
 */
@Component({
  selector: 'app-acceptance-form-dialog',
  imports: [ReactiveFormsModule, Alert, DateInput, FormActions, Modal, SearchSelect, SelectOption],
  templateUrl: './acceptance-form-dialog.html',
  styleUrls: [
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/form-sections.scss',
    '../../styles/pill-choices.scss',
  ],
})
export class AcceptanceFormDialog implements OnInit {
  private service = inject(SupervisionAcceptancesService);
  private documents = inject(SupervisionDocumentsService);
  private lookups = inject(SupervisionLookupsService);
  private toast = inject(ToastService);
  private host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** null = محضر جديد */
  record = input<SupervisionAcceptance | null>(null);
  contract = input<ContractRef | null>(null);
  /** نوع المحضر الجديد من خطوته؛ 0 = يُختار هنا */
  presetKind = input(0);
  saved = output<SupervisionAcceptance>();
  closed = output<void>();

  can = inject(SupervisionAccess).can;
  contractLabel = contractLabel;
  readonly rejected = AcceptanceResult.Rejected;
  readonly monthsAr = monthsAr;
  today = localDateInput();
  results = this.lookups.enum('acceptanceResult');
  private allKinds = this.lookups.enum('documentKind');
  kinds = computed(() => this.allKinds().filter((k) => ACCEPTANCE_KINDS.includes(k.value)));
  kind = signal<number>(DocumentKind.ProvisionalAcceptance);
  final = computed(() => this.kind() === DocumentKind.FinalAcceptance);
  result = signal(0);
  /** المؤقت المقبول وحده يبدأ به الضمان */
  startsWarranty = computed(() => !this.final() && this.result() !== AcceptanceResult.Rejected);
  needsNotes = computed(() => this.result() > AcceptanceResult.Accepted);
  /** لا يُكشف قبل انتهاء الأعمال؛ وللنهائي يقول الخادم موعد استلامه المؤقت */
  earliest = signal('');
  /** مدة الضمان في العقد؛ null = لا نعرفها هنا، فيحسبها الخادم */
  months = signal<number | null>(null);
  contracts = new ContractPicker(
    () => null,
    () => this.kind(),
  );
  saving = signal(false);
  error = signal('');
  form = new FormGroup({
    kind: new FormControl<number>(DocumentKind.ProvisionalAcceptance, { nonNullable: true }),
    contractId: new FormControl(0, { nonNullable: true, validators: Validators.min(1) }),
    paperNumber: new FormControl('', { nonNullable: true }),
    documentDate: new FormControl('', { nonNullable: true, validators: Validators.required }),
    /** null = آخر قرار للعقد */
    committeeDocumentId: new FormControl<number | null>(null),
    inspectionDate: new FormControl('', { nonNullable: true, validators: Validators.required }),
    result: new FormControl(0, { nonNullable: true, validators: Validators.min(1) }),
    committeeNotes: new FormControl('', { nonNullable: true }),
    warrantyStart: new FormControl('', { nonNullable: true }),
    warrantyEnd: new FormControl('', { nonNullable: true }),
    contractorSignerName: new FormControl('', { nonNullable: true }),
    ownerDelegateName: new FormControl('', { nonNullable: true }),
    claimNumber: new FormControl('', { nonNullable: true }),
    claimDate: new FormControl('', { nonNullable: true }),
    summary: new FormControl('', { nonNullable: true }),
  });

  /** قرارات تشكيل لجنة هذا النوع على العقد نفسه */
  findCommittees: SelectSearch = (term) =>
    this.documents
      .list({
        search: term || null,
        contractId: this.form.controls.contractId.value,
        kind: this.final() ? DocumentKind.FinalCommittee : DocumentKind.ProvisionalCommittee,
      })
      .pipe(
        map(({ items }) =>
          items.map((d) => ({
            value: d.id,
            label: d.number,
            hint: `${dayText(d.documentDate)}، ${d.statusName}`,
          })),
        ),
      );

  constructor() {
    const c = this.form.controls;
    c.kind.valueChanges.pipe(takeUntilDestroyed()).subscribe((kind) => {
      this.kind.set(kind);
      const picked = this.contracts.find(c.contractId.value);
      if (picked && !takesKind(picked, kind)) c.contractId.setValue(0);
      c.committeeDocumentId.setValue(null);
    });
    c.contractId.valueChanges.pipe(takeUntilDestroyed()).subscribe((id) => {
      c.committeeDocumentId.setValue(null);
      this.setContract(this.contracts.find(id));
    });
    c.result.valueChanges.pipe(takeUntilDestroyed()).subscribe((result) => {
      this.result.set(result);
      c.committeeNotes.setValidators(
        this.needsNotes() ? [Validators.required, Validators.pattern(/\S/)] : null,
      );
      c.committeeNotes.updateValueAndValidity();
    });
    merge(c.inspectionDate.valueChanges, c.warrantyStart.valueChanges)
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.suggestWarranty());
  }

  ngOnInit() {
    const c = this.form.controls;
    const r = this.record();
    if (!r) {
      c.kind.setValue(this.presetKind() || DocumentKind.ProvisionalAcceptance);
      c.contractId.reset(this.contract()?.id ?? 0, { emitEvent: false });
      this.setContract(this.contract());
      return;
    }
    const d = r.document;
    const day = (value: string | null) => value?.slice(0, 10) ?? '';
    this.months.set(r.warrantyMonths);
    this.earliest.set(
      d.kind === DocumentKind.FinalAcceptance ? '' : day(d.contract!.actualEndDate),
    );
    this.kind.set(d.kind);
    // فترة ضمان كُتبت بغير مدة العقد: لا يبدّلها تغيير يوم الكشف
    if (day(r.warrantyStart) !== day(r.inspectionDate)) c.warrantyStart.markAsDirty();
    if (r.warrantyStart && day(r.warrantyEnd) !== addMonths(day(r.warrantyStart), r.warrantyMonths))
      c.warrantyEnd.markAsDirty();
    this.form.patchValue(
      {
        kind: d.kind,
        contractId: d.contract!.id,
        paperNumber: d.paperNumber ?? '',
        documentDate: day(d.documentDate),
        committeeDocumentId: r.committeeDocumentId,
        inspectionDate: day(r.inspectionDate),
        committeeNotes: r.committeeNotes ?? '',
        warrantyStart: day(r.warrantyStart),
        warrantyEnd: day(r.warrantyEnd),
        contractorSignerName: r.contractorSignerName ?? '',
        ownerDelegateName: r.ownerDelegateName ?? '',
        claimNumber: r.claimNumber ?? '',
        claimDate: day(r.claimDate),
        summary: d.summary ?? '',
      },
      { emitEvent: false },
    );
    c.result.setValue(r.result);
  }

  shown(name: 'contractId' | 'documentDate' | 'inspectionDate' | 'result' | 'committeeNotes') {
    const control = this.form.controls[name];
    return control.touched && control.invalid;
  }

  save() {
    if (this.saving() || !formReady(this.form, this.host)) return;
    const r = this.record();
    const v = this.form.getRawValue();
    const text = (value: string) => value.trim() || null;
    const [final, warranty] = [this.final(), this.startsWarranty()];
    const body = {
      kind: v.kind,
      contractId: v.contractId,
      paperNumber: text(v.paperNumber),
      documentDate: v.documentDate,
      summary: text(v.summary),
      committeeDocumentId: v.committeeDocumentId,
      inspectionDate: v.inspectionDate,
      result: v.result,
      committeeNotes: text(v.committeeNotes),
      warrantyStart: (warranty && v.warrantyStart) || null,
      warrantyEnd: (warranty && v.warrantyEnd) || null,
      contractorSignerName: final ? null : text(v.contractorSignerName),
      ownerDelegateName: final ? null : text(v.ownerDelegateName),
      claimNumber: final ? text(v.claimNumber) : null,
      claimDate: (final && v.claimDate) || null,
      rowVersion: r?.document.rowVersion ?? null,
    };
    const call = r ? this.service.update(r.document.id, body) : this.service.create(body);
    trackRequest(call, this.saving, this.error, (saved) => {
      this.toast.success(r ? 'حُفظ التعديل' : `أُضيف المحضر ${saved.document.number}`, 'save');
      this.saved.emit(saved);
    });
  }

  private setContract(contract: ContractRef | null) {
    this.months.set(contract?.terms?.warrantyMonths ?? null);
    this.earliest.set(this.final() ? '' : (contract?.actualEndDate?.slice(0, 10) ?? ''));
    this.suggestWarranty();
  }

  /** من يوم الكشف ولمدة الضمان في العقد، ما لم يكتب المستخدم غيرهما */
  private suggestWarranty() {
    const { inspectionDate, warrantyStart, warrantyEnd } = this.form.controls;
    if (!inspectionDate.value) return;
    if (warrantyStart.pristine) warrantyStart.setValue(inspectionDate.value, { emitEvent: false });
    const months = this.months();
    if (warrantyEnd.pristine && warrantyStart.value && months !== null)
      warrantyEnd.setValue(addMonths(warrantyStart.value, months), { emitEvent: false });
  }
}
