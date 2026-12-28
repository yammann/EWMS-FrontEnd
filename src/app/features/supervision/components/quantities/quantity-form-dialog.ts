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
import {
  FormArray,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  ValidatorFn,
  Validators,
} from '@angular/forms';
import { orEmpty } from '@core/http/or-empty';
import { localDateInput } from '@core/utils/format';
import { integer, maxDecimals } from '@core/utils/validators';
import { Alert } from '@shared/ui/alert';
import { DateInput } from '@shared/ui/date-input';
import { FormActions } from '@shared/ui/form-actions';
import { Modal } from '@shared/ui/modal';
import { SearchSelect, SelectOption } from '@shared/ui/search-select';
import { ToastService } from '@shared/ui/toast.service';
import { trackRequest } from '@shared/ui/track-request';
import { SupervisionAccess } from '../../data-access/supervision-access';
import { SupervisionLookupsService } from '../../data-access/supervision-lookups.service';
import { SupervisionReportsService } from '../../data-access/supervision-reports.service';
import {
  CommitteeRole,
  DocumentKind,
  DocumentSource,
  SupervisionEmployee,
  SupervisionQuantityReport,
} from '../../data-access/supervision.models';
import { ContractPicker, ContractRef, contractLabel } from '../../utils/contract-picker';
import {
  MAX_MEMBERS,
  MAX_PEOPLE,
  PersonForm,
  memberForm,
  membersValue,
  oneChairman,
  peopleValue,
  personForm,
} from '../../utils/people-form';
import { formReady } from '../../utils/reveal-invalid';
import { PeopleFields } from '../documents/people-fields';

const periodOrder: ValidatorFn = (form) => {
  const { periodFrom, periodTo } = form.value;
  return periodFrom && periodTo && periodTo < periodFrom ? { period: true } : null;
};

/**
 * بيانات محضر الحصر P_04. الكميات تُدخل بعده في شبكتها أو من Excel. طريقة الكميات (للفترة أو من بداية العقد) خياران
 * ظاهران بنصيهما: الخطأ فيها يفسد كل النسب.
 * والحصر الفعلي عند الاستلام PC_03_02 (kind = 42) قياس المنفَّذ كله من بداية العقد، بلجنته بدل أسماء الورقة.
 */
@Component({
  selector: 'app-quantity-form-dialog',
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
  templateUrl: './quantity-form-dialog.html',
  styleUrls: [
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/form-sections.scss',
  ],
  styles: [
    `
    .choices { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; border: 0; margin: 0; padding: 0; }
    .choices legend { padding: 0; margin-bottom: 6px; }
    .choice { display: grid; grid-template-columns: auto 1fr; gap: 2px 10px; align-items: start; padding: 14px; border: 2px solid var(--separator); border-radius: var(--radius-md); cursor: pointer; }
    .choice input { margin-top: 4px; }
    .choice span { grid-column: 2; color: var(--ink-600); font-size: var(--text-base); }
    .choice:has(:checked) { border-color: var(--brand-500); background: var(--brand-50); }
    .choice:has(:focus-visible) { outline: 2px solid var(--brand-500); outline-offset: 2px; }
    @media (max-width: 560px) { .choices { grid-template-columns: minmax(0, 1fr); } }
  `,
  ],
})
export class QuantityFormDialog implements OnInit {
  private service = inject(SupervisionReportsService);
  private lookups = inject(SupervisionLookupsService);
  private toast = inject(ToastService);
  private host = inject<ElementRef<HTMLElement>>(ElementRef);
  private orgWide = inject(SupervisionAccess).can().orgWide;

  /** null = محضر جديد */
  report = input<SupervisionQuantityReport | null>(null);
  contract = input<ContractRef | null>(null);
  /** نوع المحضر الجديد؛ ونوع المحفوظ من وثيقته */
  kind = input<number>(DocumentKind.QuantityReport);
  saved = output<SupervisionQuantityReport>();
  closed = output<void>();

  readonly maxPeople = MAX_PEOPLE;
  readonly maxMembers = MAX_MEMBERS;
  survey = computed(
    () => (this.report()?.document.kind ?? this.kind()) === DocumentKind.QuantitySurvey,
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
  form = new FormGroup(
    {
      contractId: new FormControl(0, { nonNullable: true, validators: Validators.min(1) }),
      source: new FormControl<number>(DocumentSource.ExecutingBranch, { nonNullable: true }),
      paperNumber: new FormControl('', { nonNullable: true }),
      documentDate: new FormControl('', { nonNullable: true, validators: Validators.required }),
      stageNumber: new FormControl<number | null>(null, [
        Validators.min(1),
        Validators.max(999),
        integer,
      ]),
      isFinal: new FormControl(false, { nonNullable: true }),
      isCumulative: new FormControl(false, { nonNullable: true }),
      periodFrom: new FormControl('', { nonNullable: true, validators: Validators.required }),
      periodTo: new FormControl('', { nonNullable: true, validators: Validators.required }),
      progressPercent: new FormControl<number | null>(null, [
        Validators.min(0),
        Validators.max(100),
        maxDecimals(2),
      ]),
      summary: new FormControl('', { nonNullable: true }),
      people: new FormArray<PersonForm>([]),
      /** لجنة الحصر الفعلي */
      members: new FormArray<PersonForm>([]),
    },
    periodOrder,
  );

  constructor() {
    this.form.controls.contractId.valueChanges.pipe(takeUntilDestroyed()).subscribe((id) => {
      const contract = this.contracts.find(id);
      this.fromStart(contract);
      this.loadEmployees(contract?.branchId);
    });
  }

  ngOnInit() {
    const r = this.report();
    const c = this.form.controls;
    if (this.survey()) c.members.addValidators(oneChairman);
    if (r) {
      const d = r.document;
      d.members.forEach((m) => c.members.push(memberForm(m), { emitEvent: false }));
      d.people.forEach((p) => c.people.push(personForm(p), { emitEvent: false }));
      c.contractId.reset(d.contract!.id, { emitEvent: false });
      this.form.patchValue(
        {
          source: d.source,
          paperNumber: d.paperNumber ?? '',
          documentDate: d.documentDate.slice(0, 10),
          stageNumber: r.stageNumber,
          isFinal: r.isFinal,
          isCumulative: r.isCumulative,
          periodFrom: r.periodFrom.slice(0, 10),
          periodTo: r.periodTo.slice(0, 10),
          progressPercent: r.progressPercent,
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
    if (this.survey()) {
      c.members.push(personForm({ role: CommitteeRole.Chairman }), { emitEvent: false });
      this.fromStart(contract);
    }
    this.form.updateValueAndValidity();
    if (contract || !this.orgWide) this.loadEmployees(contract?.branchId);
  }

  shown(name: Exclude<keyof typeof this.form.controls, 'people' | 'members'>) {
    const control = this.form.controls[name];
    return control.touched && control.invalid;
  }

  save() {
    if (this.saving() || !formReady(this.form, this.host)) return;
    const r = this.report();
    const v = this.form.getRawValue();
    const body = {
      ...v,
      paperNumber: v.paperNumber.trim() || null,
      summary: v.summary.trim() || null,
      ...(this.survey()
        ? {
            kind: DocumentKind.QuantitySurvey,
            source: DocumentSource.Administration,
            isFinal: true,
            isCumulative: true,
            people: null,
            members: membersValue(this.form.controls.members),
          }
        : {
            kind: DocumentKind.QuantityReport,
            people: peopleValue(this.form.controls.people),
            members: null,
          }),
      lines: null,
      rowVersion: r?.document.rowVersion ?? null,
    };
    const call = r
      ? this.service.updateQuantity(r.document.id, body)
      : this.service.createQuantity(body);
    trackRequest(call, this.saving, this.error, (saved) => {
      this.toast.success(r ? 'حُفظ التعديل' : `أُضيف المحضر ${saved.document.number}`, 'save');
      this.saved.emit(saved);
    });
  }

  /** الحصر الفعلي يبدأ من مباشرة العقد ما لم تُكتب بداية غيرها */
  private fromStart(contract: ContractRef | null) {
    const { periodFrom } = this.form.controls;
    if (this.survey() && contract?.commencementDate && !periodFrom.dirty)
      periodFrom.setValue(contract.commencementDate.slice(0, 10));
  }

  private loadEmployees(branchId: number | undefined) {
    this.lookups
      .employees(this.orgWide ? branchId : null)
      .pipe(orEmpty(() => undefined))
      .subscribe((list) => this.employees.set(list));
  }
}
