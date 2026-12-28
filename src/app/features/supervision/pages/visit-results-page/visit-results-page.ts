import { Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { orEmpty } from '@core/http/or-empty';
import { maxDecimals } from '@core/utils/validators';
import { ActionButton } from '@shared/ui/action-button';
import { Alert } from '@shared/ui/alert';
import { DateInput } from '@shared/ui/date-input';
import { EmptyState } from '@shared/ui/empty-state';
import { PageForm } from '@shared/ui/page-form';
import { PageHeader } from '@shared/ui/page-header';
import { ToastService } from '@shared/ui/toast.service';
import { trackRequest } from '@shared/ui/track-request';
import { PeopleFields } from '../../components/documents/people-fields';
import { FieldResultsFields } from '../../components/visits/field-results-fields';
import { SupervisionAccess } from '../../data-access/supervision-access';
import { SupervisionLookupsService } from '../../data-access/supervision-lookups.service';
import { SupervisionVisitsService } from '../../data-access/supervision-visits.service';
import { SupervisionEmployee, SupervisionVisit } from '../../data-access/supervision.models';
import { FieldResultsEntry } from '../../utils/field-results-entry';
import { MAX_PEOPLE, PersonForm, peopleValue, personForm } from '../../utils/people-form';

/**
 * نتائج الزيارة بترتيب ورقتها P_03: الزيارة ومن خرج، الأعمال الجارية، الفحوص، ملاحظات جديدة، متابعة السابقة، التوصيات.
 * تُحفظ أكثر من مرة حتى الأرشفة، والقوائم تُرسل كاملة.
 */
@Component({
  selector: 'app-visit-results-page',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    ActionButton,
    Alert,
    DateInput,
    EmptyState,
    PageForm,
    PageHeader,
    FieldResultsFields,
    PeopleFields,
  ],
  templateUrl: './visit-results-page.html',
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/form-sections.scss',
    '../../styles/supervision.scss',
  ],
  styles: [`form { display: grid; gap: 20px; }`],
})
export class VisitResultsPage extends FieldResultsEntry {
  private service = inject(SupervisionVisitsService);
  private lookups = inject(SupervisionLookupsService);
  private router = inject(Router);
  private toast = inject(ToastService);

  can = inject(SupervisionAccess).can;
  id = Number(inject(ActivatedRoute).snapshot.paramMap.get('id'));
  visit = signal<SupervisionVisit | null>(null);
  loading = signal(false);
  loadError = signal('');
  saving = signal(false);
  error = signal('');
  employees = signal<SupervisionEmployee[]>([]);
  readonly maxPeople = MAX_PEOPLE;

  form = new FormGroup({
    visitedAt: this.visitedAt,
    contractorRepresentative: new FormControl('', { nonNullable: true }),
    siteEngineer: new FormControl('', { nonNullable: true }),
    people: new FormArray<PersonForm>([], Validators.minLength(1)),
    worksInProgress: new FormControl('', { nonNullable: true }),
    workProgressPercent: new FormControl<number | null>(null, [
      Validators.min(0),
      Validators.max(100),
      maxDecimals(2),
    ]),
    ...this.lists,
    recommendations: new FormControl('', { nonNullable: true }),
    referredTo: new FormControl('', { nonNullable: true }),
    nextVisitDate: new FormControl('', { nonNullable: true, validators: this.notBeforeVisit }),
  });

  constructor() {
    super();
    this.visitedAt.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe(() =>
        this.form.controls.nextVisitDate.updateValueAndValidity({ emitEvent: false }),
      );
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

  shown(name: 'visitedAt' | 'workProgressPercent' | 'nextVisitDate') {
    const control = this.form.controls[name];
    return control.touched && control.invalid;
  }

  save() {
    if (this.saving()) return;
    const problem = this.problem(this.form);
    this.error.set(problem ?? '');
    if (problem !== null) return;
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
      ...this.listsValue(),
      rowVersion: this.visit()!.document.rowVersion,
    };
    trackRequest(this.service.saveResults(this.id, body), this.saving, this.error, () => {
      this.form.markAsPristine();
      this.toast.success('حُفظت نتائج الزيارة', 'save');
      this.router.navigate(['/supervision/visits', this.id]);
    });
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
    this.fillLists(visit);
    this.form.markAsPristine();
    this.lookups
      .employees(this.can().orgWide ? d.branchId : null)
      .pipe(orEmpty(() => undefined))
      .subscribe((list) => this.employees.set(list));
    if (this.can().viewContracts && d.contract) this.loadItems(d.contract.id);
  }
}
