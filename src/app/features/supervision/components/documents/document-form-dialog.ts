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
import { map, tap } from 'rxjs';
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
import { SupervisionDocumentsService } from '../../data-access/supervision-documents.service';
import { SupervisionLookupsService } from '../../data-access/supervision-lookups.service';
import { SupervisionProjectsService } from '../../data-access/supervision-projects.service';
import {
  CommitteeRole,
  DocumentKind,
  DocumentSource,
  SupervisionContract,
  SupervisionDocument,
  SupervisionEmployee,
  SupervisionProject,
} from '../../data-access/supervision.models';
import { ContractPicker, contractLabel } from '../../utils/contract-picker';
import {
  ACCEPTANCE_COMMITTEES,
  GENERAL_KINDS,
  MILESTONE_KINDS,
  SUMMARY_KINDS,
  isProjectOpen,
  takesKind,
} from '../../utils/document-kinds';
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
import { PeopleFields } from './people-fields';

/**
 * وثيقة يكفيها رأسها: لجنة التنفيذ، استلام الموقع، أمر المباشرة، انتهاء الأعمال، ورق الأرشيف، وقرارا لجنتي الاستلام. تُحفظ مسودة، ثم تُرفع
 * صورتها الموقّعة وتُؤرشف من صفحتها. النوع والمشروع والعقد لا تتغيّر بعد الإضافة.
 */
@Component({
  selector: 'app-document-form-dialog',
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
  templateUrl: './document-form-dialog.html',
  styleUrls: [
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/form-sections.scss',
  ],
})
export class DocumentFormDialog implements OnInit {
  private service = inject(SupervisionDocumentsService);
  private projects = inject(SupervisionProjectsService);
  private lookups = inject(SupervisionLookupsService);
  private toast = inject(ToastService);
  private host = inject<ElementRef<HTMLElement>>(ElementRef);
  private orgWide = inject(SupervisionAccess).can().orgWide;

  /** null = وثيقة جديدة */
  doc = input<SupervisionDocument | null>(null);
  /** نوع محدد مسبقاً (من خطوات الاستلام)؛ 0 = يُختار */
  presetKind = input(0);
  /** مكان الإضافة: مشروع أو عقد مفتوحة صفحته؛ بلا أي منهما يُختاران */
  project = input<Pick<SupervisionProject, 'id' | 'name' | 'branchId'> | null>(null);
  contract = input<SupervisionContract | null>(null);
  saved = output<SupervisionDocument>();
  closed = output<void>();

  readonly maxPeople = MAX_PEOPLE;
  readonly maxMembers = MAX_MEMBERS;
  readonly kindOf = DocumentKind;
  contractLabel = contractLabel;
  today = localDateInput();
  sources = this.lookups.enum('documentSource');
  private allKinds = this.lookups.enum('documentKind');
  /** ما يكفيه رأسه؛ وفي صفحة عقد لا يُعرض قرار لجنة لا تناسبه حالة العقد */
  kinds = computed(() => {
    const contract = this.contract();
    return this.allKinds().filter(
      (k) =>
        GENERAL_KINDS.includes(k.value) &&
        (!contract || !ACCEPTANCE_COMMITTEES.includes(k.value) || takesKind(contract, k.value)),
    );
  });
  employees = signal<SupervisionEmployee[]>([]);
  saving = signal(false);
  error = signal('');

  form = new FormGroup({
    kind: new FormControl(0, { nonNullable: true, validators: Validators.min(1) }),
    projectId: new FormControl(0, { nonNullable: true, validators: Validators.min(1) }),
    contractId: new FormControl(0, { nonNullable: true }),
    source: new FormControl<number>(DocumentSource.Administration, { nonNullable: true }),
    paperNumber: new FormControl('', { nonNullable: true }),
    documentDate: new FormControl('', { nonNullable: true, validators: Validators.required }),
    effectiveDate: new FormControl('', { nonNullable: true }),
    siteHandoverDate: new FormControl('', { nonNullable: true }),
    summary: new FormControl('', { nonNullable: true }),
    people: new FormArray<PersonForm>([]),
    members: new FormArray<PersonForm>([]),
  });
  kind = signal(0);
  milestone = computed(() => MILESTONE_KINDS.includes(this.kind()));
  summaryNeeded = computed(() => SUMMARY_KINDS.includes(this.kind()));
  /** قرار لجنة استلام: لعقد، وأعضاؤه موقّعو المحضر، ومصدره الإدارة دائماً */
  acceptance = computed(() => ACCEPTANCE_COMMITTEES.includes(this.kind()));
  committee = computed(() => this.kind() === DocumentKind.Committee || this.acceptance());
  contractNeeded = computed(() => this.milestone() || this.acceptance());
  heading = computed(() => {
    if (this.doc()) return `تعديل ${this.acceptance() ? this.doc()!.kindName : 'الوثيقة'}`;
    const preset = this.kinds().find((k) => k.value === this.presetKind());
    return preset?.name ?? 'وثيقة جديدة';
  });

  /** فرع كل مشروع ظهر في البحث: منه موظفو نظرة المؤسسة */
  private branches = new Map<number, number>();
  findProjects: SelectSearch = (term) =>
    this.projects.list({ search: term || null }).pipe(
      tap(({ items }) => items.forEach((p) => this.branches.set(p.id, p.branchId))),
      map(({ items }) =>
        items.map((p) => ({
          value: p.id,
          label: `${p.code} — ${p.name}`,
          disabled: !isProjectOpen(p.status),
          hint: isProjectOpen(p.status) ? null : `المشروع ${p.statusName}`,
        })),
      ),
    );
  contracts = new ContractPicker(
    () => this.form.controls.projectId.value || null,
    () => this.kind(),
  );

  constructor() {
    const c = this.form.controls;
    c.kind.valueChanges.pipe(takeUntilDestroyed()).subscribe((kind) => this.applyKind(kind));
    c.projectId.valueChanges.pipe(takeUntilDestroyed()).subscribe((id) => {
      c.contractId.setValue(0);
      this.loadEmployees(this.branches.get(id));
    });
  }

  ngOnInit() {
    const d = this.doc();
    if (d) {
      this.fill(d);
      return;
    }
    const contract = this.contract();
    const projectId = contract?.projectId ?? this.project()?.id ?? 0;
    this.form.controls.projectId.reset(projectId, { emitEvent: false });
    this.form.controls.contractId.reset(contract?.id ?? 0);
    if (this.presetKind()) this.form.controls.kind.setValue(this.presetKind());
    if (projectId) this.loadEmployees(contract?.branchId ?? this.project()?.branchId);
  }

  shown(name: Exclude<keyof typeof this.form.controls, 'people' | 'members'>) {
    const control = this.form.controls[name];
    return control.touched && control.invalid;
  }

  save() {
    if (this.saving() || !formReady(this.form, this.host)) return;
    const d = this.doc();
    const v = this.form.getRawValue();
    const text = (value: string) => value.trim() || null;
    const body = {
      projectId: v.projectId,
      kind: v.kind,
      contractId: v.contractId || null,
      source: this.acceptance() ? DocumentSource.Administration : v.source,
      paperNumber: text(v.paperNumber),
      documentDate: v.documentDate,
      effectiveDate: this.milestone() ? v.effectiveDate : null,
      siteHandoverDate:
        v.kind === DocumentKind.SiteReceipt || v.kind === DocumentKind.Commencement
          ? v.siteHandoverDate || null
          : null,
      summary: text(v.summary),
      people: this.acceptance() ? null : peopleValue(this.form.controls.people),
      members: this.committee() ? membersValue(this.form.controls.members) : null,
      rowVersion: d?.rowVersion ?? null,
    };
    const call = d ? this.service.update(d.id, body) : this.service.create(body);
    trackRequest(call, this.saving, this.error, (saved) => {
      this.toast.success(d ? 'حُفظ التعديل' : `أُضيفت الوثيقة ${saved.number}`, 'save');
      this.saved.emit(saved);
    });
  }

  private fill(d: SupervisionDocument) {
    const c = this.form.controls;
    d.people.forEach((p) => c.people.push(personForm(p), { emitEvent: false }));
    d.members.forEach((m) => c.members.push(memberForm(m), { emitEvent: false }));
    c.projectId.reset(d.projectId ?? 0, { emitEvent: false });
    this.form.patchValue({
      kind: d.kind,
      contractId: d.contract?.id ?? 0,
      source: d.source,
      paperNumber: d.paperNumber ?? '',
      documentDate: d.documentDate.slice(0, 10),
      effectiveDate: d.effectiveDate?.slice(0, 10) ?? '',
      siteHandoverDate: d.siteHandoverDate?.slice(0, 10) ?? '',
      summary: d.summary ?? '',
    });
    this.form.markAsPristine();
    this.loadEmployees(d.branchId);
  }

  /** ما يلزم كل نوع (SupervisionDocumentRules.FormProblem في الخادم) */
  private applyKind(kind: number) {
    this.kind.set(kind);
    const c = this.form.controls;
    const need = (control: FormControl, when: boolean, ...rules: ValidatorFn[]) => {
      control.setValidators(when ? rules : null);
      control.updateValueAndValidity();
    };
    const milestone = this.milestone();
    need(c.contractId, this.contractNeeded(), Validators.min(1));
    // عقد اختير لنوع قبله ولا تناسب حالتُه هذا النوع
    const picked = this.contracts.find(c.contractId.value);
    if (picked && !takesKind(picked, kind)) c.contractId.setValue(0);
    need(c.effectiveDate, milestone, Validators.required);
    need(c.siteHandoverDate, kind === DocumentKind.SiteReceipt, Validators.required);
    need(c.summary, this.summaryNeeded(), Validators.required, Validators.pattern(/\S/));
    const committee = this.committee();
    c.members.setValidators(committee ? oneChairman : null);
    if (committee && !c.members.length)
      c.members.push(personForm({ role: CommitteeRole.Chairman }));
    if (!committee) c.members.clear();
    c.members.updateValueAndValidity();
  }

  private loadEmployees(branchId: number | undefined) {
    this.lookups
      .employees(this.orgWide ? branchId : null)
      .pipe(orEmpty(() => undefined))
      .subscribe((list) => this.employees.set(list));
  }
}
