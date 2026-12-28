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
import { FormArray, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { map } from 'rxjs';
import { orEmpty } from '@core/http/or-empty';
import { localDateInput } from '@core/utils/format';
import { Alert } from '@shared/ui/alert';
import { DateInput } from '@shared/ui/date-input';
import { FormActions } from '@shared/ui/form-actions';
import { Modal } from '@shared/ui/modal';
import { SearchSelect, SelectOption, SelectSearch } from '@shared/ui/search-select';
import { ToastService } from '@shared/ui/toast.service';
import { trackRequest } from '@shared/ui/track-request';
import { SupervisionAccess } from '../../data-access/supervision-access';
import { SupervisionLookupsService } from '../../data-access/supervision-lookups.service';
import { SupervisionReportsService } from '../../data-access/supervision-reports.service';
import {
  DocumentKind,
  DocumentSource,
  SupervisionEmployee,
  SupervisionMaterialReport,
} from '../../data-access/supervision.models';
import { ContractPicker, ContractRef, contractLabel } from '../../utils/contract-picker';
import { MAX_PEOPLE, PersonForm, peopleValue, personForm } from '../../utils/people-form';
import { formReady } from '../../utils/reveal-invalid';
import { PeopleFields } from '../documents/people-fields';

/**
 * بيانات تقرير مطابقة مواد المستودع P_05 ومراجعه. المواد تُدخل بعده في شبكتها أو من Excel.
 * والمطابقة عند الاستلام PC_04_02 (kind = 44) تُوقَّع في النظام، فلا أسماء فيها.
 */
@Component({
  selector: 'app-material-form-dialog',
  imports: [
    ReactiveFormsModule,
    Alert,
    DateInput,
    FormActions,
    Modal,
    SearchSelect,
    SelectOption,
    PeopleFields,
  ],
  templateUrl: './material-form-dialog.html',
  styleUrls: [
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/form-sections.scss',
  ],
})
export class MaterialFormDialog implements OnInit {
  private service = inject(SupervisionReportsService);
  private lookups = inject(SupervisionLookupsService);
  private toast = inject(ToastService);
  private host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** null = تقرير جديد */
  report = input<SupervisionMaterialReport | null>(null);
  contract = input<ContractRef | null>(null);
  /** نوع التقرير الجديد؛ ونوع المحفوظ من وثيقته */
  kind = input<number>(DocumentKind.MaterialReport);
  saved = output<SupervisionMaterialReport>();
  closed = output<void>();

  can = inject(SupervisionAccess).can;
  private orgWide = this.can().orgWide;
  readonly maxPeople = MAX_PEOPLE;
  match = computed(
    () => (this.report()?.document.kind ?? this.kind()) === DocumentKind.MaterialMatch,
  );
  contractLabel = contractLabel;
  today = localDateInput();
  sources = this.lookups.enum('documentSource');
  contracts = new ContractPicker(
    () => null,
    () => this.kind(),
  );
  employees = signal<SupervisionEmployee[]>([]);
  saving = signal(false);
  error = signal('');
  form = new FormGroup({
    contractId: new FormControl(0, { nonNullable: true, validators: Validators.min(1) }),
    source: new FormControl<number>(DocumentSource.ExecutingBranch, { nonNullable: true }),
    paperNumber: new FormControl('', { nonNullable: true }),
    documentDate: new FormControl('', { nonNullable: true, validators: Validators.required }),
    warehouseName: new FormControl('', { nonNullable: true }),
    receivedByName: new FormControl('', { nonNullable: true }),
    receivedDate: new FormControl('', { nonNullable: true }),
    withdrawalReportNumber: new FormControl('', { nonNullable: true }),
    withdrawalReportDate: new FormControl('', { nonNullable: true }),
    controlReportNumber: new FormControl('', { nonNullable: true }),
    controlReportDate: new FormControl('', { nonNullable: true }),
    quantityReportId: new FormControl<number | null>(null),
    summary: new FormControl('', { nonNullable: true }),
    people: new FormArray<PersonForm>([]),
  });

  /** محاضر حصر العقد نفسه */
  findReports: SelectSearch = (term) =>
    this.service
      .quantities({ search: term || null, contractId: this.form.controls.contractId.value })
      .pipe(
        map(({ items }) =>
          items.map((r) => ({
            value: r.document.id,
            label: r.document.number,
            hint: `${r.document.kindName}، حتى ${r.periodTo.slice(0, 10).replaceAll('-', '/')}، ${r.document.statusName}`,
          })),
        ),
      );

  constructor() {
    const c = this.form.controls;
    c.contractId.valueChanges.pipe(takeUntilDestroyed()).subscribe((id) => {
      c.quantityReportId.setValue(null);
      this.loadEmployees(this.contracts.find(id)?.branchId);
    });
  }

  ngOnInit() {
    const r = this.report();
    const c = this.form.controls;
    if (r) {
      const d = r.document;
      const day = (value: string | null) => value?.slice(0, 10) ?? '';
      d.people.forEach((p) => c.people.push(personForm(p), { emitEvent: false }));
      c.contractId.reset(d.contract!.id, { emitEvent: false });
      this.form.patchValue(
        {
          source: d.source,
          paperNumber: d.paperNumber ?? '',
          documentDate: day(d.documentDate),
          warehouseName: r.warehouseName ?? '',
          receivedByName: r.receivedByName ?? '',
          receivedDate: day(r.receivedDate),
          withdrawalReportNumber: r.withdrawalReportNumber ?? '',
          withdrawalReportDate: day(r.withdrawalReportDate),
          controlReportNumber: r.controlReportNumber ?? '',
          controlReportDate: day(r.controlReportDate),
          quantityReportId: r.quantityReportId,
          summary: d.summary ?? '',
        },
        { emitEvent: false },
      );
      this.form.updateValueAndValidity();
      this.loadEmployees(d.branchId);
      return;
    }
    const contract = this.contract();
    c.contractId.reset(contract?.id ?? 0, { emitEvent: false });
    this.form.updateValueAndValidity();
    if (contract || !this.orgWide) this.loadEmployees(contract?.branchId);
  }

  shown(name: 'contractId' | 'documentDate') {
    const control = this.form.controls[name];
    return control.touched && control.invalid;
  }

  save() {
    if (this.saving() || !formReady(this.form, this.host)) return;
    const r = this.report();
    const v = this.form.getRawValue();
    const text = (value: string) => value.trim() || null;
    const match = this.match();
    const body = {
      kind: match ? DocumentKind.MaterialMatch : DocumentKind.MaterialReport,
      contractId: v.contractId,
      source: match ? DocumentSource.Administration : v.source,
      paperNumber: text(v.paperNumber),
      documentDate: v.documentDate,
      warehouseName: text(v.warehouseName),
      receivedByName: text(v.receivedByName),
      receivedDate: v.receivedDate || null,
      withdrawalReportNumber: text(v.withdrawalReportNumber),
      withdrawalReportDate: v.withdrawalReportDate || null,
      controlReportNumber: text(v.controlReportNumber),
      controlReportDate: v.controlReportDate || null,
      quantityReportId: v.quantityReportId,
      summary: text(v.summary),
      people: match ? null : peopleValue(this.form.controls.people),
      lines: null,
      rowVersion: r?.document.rowVersion ?? null,
    };
    const call = r
      ? this.service.updateMaterial(r.document.id, body)
      : this.service.createMaterial(body);
    trackRequest(call, this.saving, this.error, (saved) => {
      this.toast.success(r ? 'حُفظ التعديل' : `أُضيف التقرير ${saved.document.number}`, 'save');
      this.saved.emit(saved);
    });
  }

  private loadEmployees(branchId: number | undefined) {
    this.lookups
      .employees(this.orgWide ? branchId : null)
      .pipe(orEmpty(() => undefined))
      .subscribe((list) => this.employees.set(list));
  }
}
