import { DatePipe } from '@angular/common';
import { Component, ElementRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import {
  FormArray,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  ValidatorFn,
  Validators,
} from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { of } from 'rxjs';
import { orEmpty } from '@core/http/or-empty';
import { localDateInput } from '@core/utils/format';
import { maxDecimals } from '@core/utils/validators';
import { ActionButton } from '@shared/ui/action-button';
import { Alert } from '@shared/ui/alert';
import { DateInput } from '@shared/ui/date-input';
import { EmptyState } from '@shared/ui/empty-state';
import { Icon } from '@shared/ui/icon';
import { PageForm } from '@shared/ui/page-form';
import { PageHeader } from '@shared/ui/page-header';
import { Pager } from '@shared/ui/pager';
import { SearchSelect, SelectOption, SelectSearch } from '@shared/ui/search-select';
import { ToastService } from '@shared/ui/toast.service';
import { trackRequest } from '@shared/ui/track-request';
import { PeopleFields } from '../../components/documents/people-fields';
import { SupervisionAccess } from '../../data-access/supervision-access';
import { SupervisionContractsService } from '../../data-access/supervision-contracts.service';
import { SupervisionLookupsService } from '../../data-access/supervision-lookups.service';
import { SupervisionVisitsService } from '../../data-access/supervision-visits.service';
import {
  CheckResult,
  FollowUpResult,
  SupervisionContractItem,
  SupervisionEmployee,
  SupervisionVisit,
} from '../../data-access/supervision.models';
import { PagedRows } from '../../utils/paged-rows';
import { MAX_PEOPLE, PersonForm, peopleValue, personForm } from '../../utils/people-form';
import { formReady } from '../../utils/reveal-invalid';
import {
  CheckForm,
  CheckLink,
  FindingForm,
  FollowUpForm,
  FollowedFinding,
  MAX_CHECKS,
  MAX_FINDINGS,
  checkForm,
  checkValue,
  findingForm,
  findingValue,
  followUpForm,
  followUpValue,
} from '../../utils/visit-results-form';

const ITEMS_SHOWN = 50;

/**
 * نتائج الزيارة بترتيب ورقتها P_03: الزيارة ومن خرج، الأعمال الجارية، الفحوص، ملاحظات جديدة، متابعة السابقة، التوصيات.
 * تُحفظ أكثر من مرة حتى الأرشفة، والقوائم تُرسل كاملة.
 */
@Component({
  selector: 'app-visit-results-page',
  imports: [
    DatePipe,
    ReactiveFormsModule,
    RouterLink,
    ActionButton,
    Alert,
    DateInput,
    EmptyState,
    Icon,
    PageForm,
    PageHeader,
    Pager,
    SearchSelect,
    SelectOption,
    PeopleFields,
  ],
  templateUrl: './visit-results-page.html',
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/form-sections.scss',
    '../../../../shared/styles/list-tools.scss',
    '../../styles/supervision.scss',
  ],
  styles: [
    `
    form { display: grid; gap: 20px; }
    .check-row { grid-template-columns: minmax(0, 2fr) minmax(0, 1.4fr) minmax(0, 1fr) minmax(0, 1.4fr) auto; }
    .finding-row { grid-template-columns: repeat(3, minmax(0, 1fr)) auto; }
    .follow-row { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .row .full { grid-column: 1 / -1; }
    .row p { margin: 0; overflow-wrap: anywhere; }
    .open-finding { justify-self: start; }
    @media (max-width: 900px) { .check-row, .finding-row { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
    @media (max-width: 560px) { .check-row, .finding-row, .follow-row { grid-template-columns: minmax(0, 1fr); } }
  `,
  ],
})
export class VisitResultsPage {
  private service = inject(SupervisionVisitsService);
  private contracts = inject(SupervisionContractsService);
  private lookups = inject(SupervisionLookupsService);
  private router = inject(Router);
  private toast = inject(ToastService);
  private host = inject<ElementRef<HTMLElement>>(ElementRef);

  can = inject(SupervisionAccess).can;
  id = Number(inject(ActivatedRoute).snapshot.paramMap.get('id'));
  visit = signal<SupervisionVisit | null>(null);
  loading = signal(false);
  loadError = signal('');
  saving = signal(false);
  error = signal('');
  employees = signal<SupervisionEmployee[]>([]);
  readonly maxPeople = MAX_PEOPLE;
  readonly maxChecks = MAX_CHECKS;
  readonly maxFindings = MAX_FINDINGS;
  readonly nonConforming = CheckResult.NonConforming;
  readonly closing = FollowUpResult.Closed;
  readonly continues = FollowUpResult.Continues;
  checkResults = this.lookups.enum('checkResult');
  priorities = this.lookups.enum('findingPriority');
  followUpResults = this.lookups.enum('followUpResult');
  endOfToday = `${localDateInput()}T23:59`;

  /** مواعيد المعالجة والزيارة التالية لا تكون قبل يوم الزيارة */
  private notBeforeVisit: ValidatorFn = (control) =>
    control.value && this.day() && control.value < this.day() ? { beforeVisit: true } : null;
  form = new FormGroup({
    visitedAt: new FormControl('', { nonNullable: true, validators: Validators.required }),
    contractorRepresentative: new FormControl('', { nonNullable: true }),
    siteEngineer: new FormControl('', { nonNullable: true }),
    people: new FormArray<PersonForm>([], Validators.minLength(1)),
    worksInProgress: new FormControl('', { nonNullable: true }),
    workProgressPercent: new FormControl<number | null>(null, [
      Validators.min(0),
      Validators.max(100),
      maxDecimals(2),
    ]),
    checks: new FormArray<CheckForm>([]),
    findings: new FormArray<FindingForm>([]),
    followUps: new FormArray<FollowUpForm>([]),
    recommendations: new FormControl('', { nonNullable: true }),
    referredTo: new FormControl('', { nonNullable: true }),
    nextVisitDate: new FormControl('', {
      nonNullable: true,
      validators: (c) => this.notBeforeVisit(c),
    }),
  });
  checks = new PagedRows(this.form.controls.checks);
  findings = new PagedRows(this.form.controls.findings);
  followUps = new PagedRows(this.form.controls.followUps);
  private visitedAt = toSignal(this.form.controls.visitedAt.valueChanges, { initialValue: '' });
  visitDay = computed(() => this.visitedAt().slice(0, 10));

  /** بنود العقد لمن يعرض العقود؛ وإلا يختفي الحقل */
  private items = signal<SupervisionContractItem[]>([]);
  hasItems = computed(() => this.items().length > 0);
  private itemLabels = computed(
    () => new Map(this.items().map((i) => [i.id, `${i.code} — ${i.description}`])),
  );
  findItems: SelectSearch = (term) => {
    const words = term.trim();
    return of(
      [...this.itemLabels()]
        .filter(([, label]) => label.includes(words))
        .slice(0, ITEMS_SHOWN)
        .map(([value, label]) => ({ value, label })),
    );
  };
  itemLabel = (id: number | null) => (id ? (this.itemLabels().get(id) ?? null) : null);

  /** ما يُربط به الفحص: ملاحظات هذا النموذج، ثم ملاحظات العقد السابقة */
  links = computed<{ value: CheckLink; label: string }[]>(() => [
    ...this.findings.all().map((row, i) => ({
      value: row as FindingForm,
      label: this.findingLabel(row as FindingForm, i),
    })),
    ...this.followUps.all().map((row) => {
      const finding = (row as FollowUpForm).controls.finding.value;
      return { value: finding.id, label: `${finding.refNumber} — ${finding.description}` };
    }),
  ]);

  constructor() {
    this.form.controls.visitedAt.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      const { findings, followUps, nextVisitDate } = this.form.controls;
      for (const row of findings.controls)
        row.controls.dueDate.updateValueAndValidity({ emitEvent: false });
      for (const row of followUps.controls) row.updateValueAndValidity({ emitEvent: false });
      nextVisitDate.updateValueAndValidity({ emitEvent: false });
    });
    this.load();
  }

  load() {
    trackRequest(this.service.get(this.id), this.loading, this.loadError, (visit) => {
      if (!visit.canEnterResults) {
        this.toast.info(`الزيارة ${visit.stateName}، فلا تُدخل نتائجها.`);
        this.router.navigate(['/supervision/visits', this.id]);
        return;
      }
      this.fill(visit);
    });
  }

  findingLabel(row: FindingForm, index: number) {
    const { refNumber, description } = row.getRawValue();
    return `${refNumber ?? `ملاحظة جديدة ${index + 1}`}${description ? ` — ${description}` : ''}`;
  }

  shown(name: 'visitedAt' | 'workProgressPercent' | 'nextVisitDate') {
    const control = this.form.controls[name];
    return control.touched && control.invalid;
  }

  addCheck() {
    this.checks.append(checkForm());
  }

  addFinding() {
    this.findings.append(findingForm(this.notBeforeVisit));
  }

  /** فحص غير مطابق: ملاحظة بنصه وبنده، مربوطة به */
  openFinding(check: CheckForm) {
    const { subject, contractItemId } = check.getRawValue();
    const finding = findingForm(this.notBeforeVisit, { description: subject, contractItemId });
    this.findings.append(finding);
    check.controls.link.setValue(finding);
  }

  /** فحص مربوط بملاحظة حُذفت يعود بلا ربط */
  removeFinding(index: number) {
    const removed = this.form.controls.findings.at(index);
    for (const check of this.form.controls.checks.controls)
      if (check.controls.link.value === removed) check.controls.link.setValue(null);
    this.findings.remove(index);
  }

  save() {
    if (this.saving()) return;
    this.error.set('');
    const { checks, findings, followUps, ...rest } = this.form.controls;
    const ready = () => formReady(this.form, this.host);
    if (Object.values(rest).some((control) => control.invalid)) {
      ready();
      return;
    }
    const lists: [string, FormArray, () => number][] = [
      ['الفحص', checks, () => this.checks.openInvalid(ready)],
      ['الملاحظة الجديدة', findings, () => this.findings.openInvalid(ready)],
      ['متابعة الملاحظة', followUps, () => this.followUps.openInvalid(ready)],
    ];
    const bad = lists.find(([, array]) => array.invalid);
    if (bad) {
      const row = bad[2]();
      const place =
        bad[1] === followUps ? followUps.at(row - 1).controls.finding.value.refNumber : row;
      this.error.set(`أكمل ${bad[0]} ${place} قبل الحفظ`);
      return;
    }
    const v = this.form.getRawValue();
    const text = (value: string) => value.trim() || null;
    const body = {
      visitedAt: v.visitedAt,
      contractorRepresentative: text(v.contractorRepresentative),
      siteEngineer: text(v.siteEngineer),
      worksInProgress: text(v.worksInProgress),
      workProgressPercent: v.workProgressPercent,
      recommendations: text(v.recommendations),
      referredTo: text(v.referredTo),
      nextVisitDate: v.nextVisitDate || null,
      people: peopleValue(this.form.controls.people),
      findings: findings.controls.map(findingValue),
      checks: checks.controls.map((row) => checkValue(row, findings.controls)),
      followUps: followUps.controls.filter((row) => row.value.result).map(followUpValue),
      rowVersion: this.visit()!.document.rowVersion,
    };
    trackRequest(this.service.saveResults(this.id, body), this.saving, this.error, () => {
      this.form.markAsPristine();
      this.toast.success('حُفظت نتائج الزيارة', 'save');
      this.router.navigate(['/supervision/visits', this.id]);
    });
  }

  private day() {
    return this.form?.controls.visitedAt.value.slice(0, 10) ?? '';
  }

  private fill(visit: SupervisionVisit) {
    this.visit.set(visit);
    const d = visit.document;
    const c = this.form.controls;
    // موعد مضى هو الأقرب إلى وقت الزيارة الفعلي
    const planned = visit.plannedAt.slice(0, 16);
    c.visitedAt.setValue(
      visit.visitedAt?.slice(0, 16) ?? (planned <= this.endOfToday ? planned : ''),
    );
    this.form.patchValue({
      contractorRepresentative: visit.contractorRepresentative ?? '',
      siteEngineer: visit.siteEngineer ?? '',
      worksInProgress: visit.worksInProgress ?? '',
      workProgressPercent: visit.workProgressPercent,
      recommendations: visit.recommendations ?? '',
      referredTo: visit.referredTo ?? '',
      nextVisitDate: visit.nextVisitDate?.slice(0, 10) ?? '',
    });
    c.people.clear();
    d.people.forEach((p) => c.people.push(personForm(p)));
    const findings = visit.findings.map((f) => findingForm(this.notBeforeVisit, f));
    this.findings.replace(findings);
    this.checks.replace(
      visit.checks.map((check) =>
        checkForm(check, findings.find((f) => f.value.id === check.findingId) ?? check.findingId),
      ),
    );
    this.followUps.replace(this.followed(visit));
    this.form.markAsPristine();
    this.lookups
      .employees(this.can().orgWide ? d.branchId : null)
      .pipe(orEmpty(() => undefined))
      .subscribe((list) => this.employees.set(list));
    if (this.can().viewContracts && d.contract)
      this.contracts.get(d.contract.id).subscribe({
        next: (contract) => this.items.set(contract.items),
        // حقل البند اختياري: يختفي ويُحفظ الباقي
        error: () => this.items.set([]),
      });
  }

  /** ملاحظات العقد السابقة بترتيب مراجعها: ما تابعته هذه الزيارة، وما لم تتابعه بعد */
  private followed(visit: SupervisionVisit) {
    const saved = visit.followUps.map((f) => {
      const finding: FollowedFinding = {
        id: f.findingId,
        refNumber: f.refNumber,
        description: f.description,
        location: null,
        dueDate: null,
        isOverdue: false,
      };
      return followUpForm(this.notBeforeVisit, finding, f);
    });
    const pending = visit.pendingFindings.map((f) => followUpForm(this.notBeforeVisit, f));
    return [...saved, ...pending].sort(
      (a, b) => a.controls.finding.value.refNumber - b.controls.finding.value.refNumber,
    );
  }
}
