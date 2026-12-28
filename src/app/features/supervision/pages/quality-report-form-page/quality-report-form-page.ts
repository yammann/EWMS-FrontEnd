import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { orEmpty } from '@core/http/or-empty';
import { ActionButton } from '@shared/ui/action-button';
import { Alert } from '@shared/ui/alert';
import { DateInput } from '@shared/ui/date-input';
import { EmptyState } from '@shared/ui/empty-state';
import { PageForm } from '@shared/ui/page-form';
import { PageHeader } from '@shared/ui/page-header';
import { SearchSelect } from '@shared/ui/search-select';
import { ToastService } from '@shared/ui/toast.service';
import { trackRequest } from '@shared/ui/track-request';
import { PeopleFields } from '../../components/documents/people-fields';
import { FieldResultsFields } from '../../components/visits/field-results-fields';
import {
  SupervisionAcceptancesService,
  SupervisionQualityService,
} from '../../data-access/supervision-acceptances.service';
import { SupervisionAccess } from '../../data-access/supervision-access';
import { SupervisionLookupsService } from '../../data-access/supervision-lookups.service';
import { SupervisionVisitsService } from '../../data-access/supervision-visits.service';
import {
  CommitteeRole,
  DocumentKind,
  DocumentStatus,
  FindingStatus,
  SupervisionEmployee,
  SupervisionQualityReport,
} from '../../data-access/supervision.models';
import { ContractPicker, contractLabel } from '../../utils/contract-picker';
import { FieldResultsEntry } from '../../utils/field-results-entry';
import {
  MAX_MEMBERS,
  PersonForm,
  memberForm,
  membersValue,
  oneChairman,
  personForm,
} from '../../utils/people-form';

/** أكثر ما يعيده الخادم في صفحة؛ وما زاد من ملاحظات العقد يظهر عند التعديل */
const OPEN_FINDINGS = 100;

/**
 * تقرير لجنة الجودة: جديد (?contract=) أو تعديل مسودة أو مرفوض. لجنته، وما تحققت منه، وتقييم كل بند، والملاحظات كما في
 * نتائج الزيارة. القوائم تُرسل كاملة.
 */
@Component({
  selector: 'app-quality-report-form-page',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    ActionButton,
    Alert,
    DateInput,
    EmptyState,
    PageForm,
    PageHeader,
    SearchSelect,
    FieldResultsFields,
    PeopleFields,
  ],
  templateUrl: './quality-report-form-page.html',
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/form-sections.scss',
    '../../styles/supervision.scss',
  ],
  styles: [
    `form { display: grid; gap: 20px; } .plain { margin: 0; padding: 0; border: 0; } .plain legend { padding: 0; margin-bottom: 8px; } .checks { grid-template-columns: repeat(auto-fit, minmax(min(100%, 240px), 1fr)); }`,
  ],
})
export class QualityReportFormPage extends FieldResultsEntry {
  private service = inject(SupervisionQualityService);
  private acceptances = inject(SupervisionAcceptancesService);
  private visits = inject(SupervisionVisitsService);
  private lookups = inject(SupervisionLookupsService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private toast = inject(ToastService);

  can = inject(SupervisionAccess).can;
  /** 0 = تقرير جديد */
  id = Number(this.route.snapshot.paramMap.get('id')) || 0;
  /** العقد الذي فُتحت الصفحة منه؛ 0 = يُختار */
  fromContract = Number(this.route.snapshot.queryParamMap.get('contract')) || 0;
  report = signal<SupervisionQualityReport | null>(null);
  contract = signal<{ number: string | null; title: string } | null>(null);
  loading = signal(false);
  loadError = signal('');
  saving = signal(false);
  error = signal('');
  employees = signal<SupervisionEmployee[]>([]);
  references = this.lookups.enum('checkedReferences');
  contracts = new ContractPicker(
    () => null,
    () => DocumentKind.QualityReport,
  );
  readonly maxMembers = MAX_MEMBERS;
  subtitle = computed(() => {
    const contract = this.contract();
    return contract ? contractLabel(contract) : 'لعقد انتهت أعماله';
  });
  rejected = computed(() => this.report()?.document.status === DocumentStatus.Rejected);
  back = this.id
    ? ['/supervision/quality-reports', this.id]
    : this.fromContract
      ? [
          '/supervision/contracts',
          this.fromContract,
          ...(this.can().viewContracts ? [] : ['acceptance']),
        ]
      : ['/supervision/acceptances'];
  backTab = this.id ? null : this.fromContract ? 'acceptance' : 'quality';

  form = new FormGroup({
    contractId: new FormControl(0, { nonNullable: true, validators: Validators.min(1) }),
    visitedAt: this.visitedAt,
    documentDate: new FormControl('', { nonNullable: true, validators: Validators.required }),
    paperNumber: new FormControl('', { nonNullable: true }),
    checkedReferences: new FormControl<number[]>([], { nonNullable: true }),
    members: new FormArray<PersonForm>([], oneChairman),
    ...this.lists,
    recommendations: new FormControl('', { nonNullable: true }),
    summary: new FormControl('', { nonNullable: true }),
  });

  constructor() {
    super();
    if (this.id) {
      this.load();
      return;
    }
    const c = this.form.controls;
    c.members.push(personForm({ role: CommitteeRole.Chairman }));
    c.contractId.valueChanges.pipe(takeUntilDestroyed()).subscribe((id) => this.picked(id));
    if (this.fromContract) c.contractId.setValue(this.fromContract);
    else if (!this.can().orgWide) this.loadEmployees(null);
  }

  load() {
    trackRequest(this.service.get(this.id), this.loading, this.loadError, (report) => {
      if (!report.document.canEdit) {
        this.toast.info(`التقرير ${report.document.statusName}، فلا يُعدَّل.`);
        this.router.navigate(['/supervision/quality-reports', this.id]);
        return;
      }
      this.fill(report);
    });
  }

  shown(name: 'contractId' | 'visitedAt' | 'documentDate') {
    const control = this.form.controls[name];
    return control.touched && control.invalid;
  }

  toggleReference(value: number) {
    const control = this.form.controls.checkedReferences;
    const picked = control.value;
    control.setValue(
      picked.includes(value) ? picked.filter((v) => v !== value) : [...picked, value],
    );
    control.markAsDirty();
  }

  save() {
    if (this.saving()) return;
    const problem = this.problem(this.form);
    this.error.set(problem ?? '');
    if (problem !== null) return;
    const v = this.form.getRawValue();
    const text = (value: string) => value.trim() || null;
    const body = {
      contractId: v.contractId,
      paperNumber: text(v.paperNumber),
      documentDate: v.documentDate,
      visitedAt: v.visitedAt,
      checkedReferences: v.checkedReferences,
      recommendations: text(v.recommendations),
      summary: text(v.summary),
      members: membersValue(this.form.controls.members),
      ...this.listsValue(),
      rowVersion: this.report()?.document.rowVersion ?? null,
    };
    const call = this.id ? this.service.update(this.id, body) : this.service.create(body);
    trackRequest(call, this.saving, this.error, ({ document }) => {
      this.form.markAsPristine();
      this.toast.success(this.id ? 'حُفظ التعديل' : `أُضيف التقرير ${document.number}`, 'save');
      this.router.navigate(['/supervision/quality-reports', document.id]);
    });
  }

  private fill(report: SupervisionQualityReport) {
    this.report.set(report);
    const d = report.document;
    this.contract.set(d.contract!);
    this.form.patchValue({
      contractId: d.contract!.id,
      visitedAt: report.visitedAt.slice(0, 16),
      documentDate: d.documentDate.slice(0, 10),
      paperNumber: d.paperNumber ?? '',
      checkedReferences: report.checkedReferences,
      recommendations: report.recommendations ?? '',
      summary: d.summary ?? '',
    });
    const members = this.form.controls.members;
    members.clear();
    d.members.forEach((m) => members.push(memberForm(m)));
    this.fillLists(report);
    this.form.markAsPristine();
    this.loadEmployees(d.branchId);
    if (this.can().viewContracts) this.loadItems(d.contract!.id);
  }

  /** عقد تقرير جديد: عنوانه وموظفو فرعه وبنوده، وملاحظاته المفتوحة لمتابعتها */
  private picked(id: number) {
    this.unlinkContract();
    this.setPending([]);
    if (this.can().viewContracts)
      this.loadItems(id, (contract) => {
        this.contract.set(contract);
        this.loadEmployees(contract.branchId);
      });
    else {
      this.acceptances
        .progress(id)
        .pipe(map((p) => p.contract))
        .subscribe({ next: (c) => this.contract.set(c), error: () => this.contract.set(null) });
      this.loadEmployees(null);
    }
    if (this.can().viewAllVisits)
      this.visits
        .findings({ contractId: id, status: FindingStatus.Open, pageSize: OPEN_FINDINGS })
        .subscribe({
          next: ({ items }) => this.form.value.contractId === id && this.setPending(items),
          // تظهر للمتابعة بعد الحفظ الأول
          error: () => this.setPending([]),
        });
  }

  private loadEmployees(branchId: number | null) {
    this.lookups
      .employees(this.can().orgWide ? branchId : null)
      .pipe(orEmpty(() => undefined))
      .subscribe((list) => this.employees.set(list));
  }
}
