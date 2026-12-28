import { Component, ElementRef, OnInit, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { orEmpty } from '@core/http/or-empty';
import { Alert } from '@shared/ui/alert';
import { DateInput } from '@shared/ui/date-input';
import { FormActions } from '@shared/ui/form-actions';
import { Modal } from '@shared/ui/modal';
import { SearchSelect, SelectOption } from '@shared/ui/search-select';
import { ToastService } from '@shared/ui/toast.service';
import { trackRequest } from '@shared/ui/track-request';
import { SupervisionAccess } from '../../data-access/supervision-access';
import { SupervisionLookupsService } from '../../data-access/supervision-lookups.service';
import { SupervisionVisitsService } from '../../data-access/supervision-visits.service';
import {
  DocumentSource,
  SupervisionContract,
  SupervisionEmployee,
  SupervisionVisit,
  VisitType,
} from '../../data-access/supervision.models';
import { ContractPicker, contractLabel } from '../../utils/contract-picker';
import { MAX_PEOPLE, PersonForm, peopleValue, personForm } from '../../utils/people-form';
import { formReady } from '../../utils/reveal-invalid';
import { PeopleFields } from '../documents/people-fields';

/** تسجيل زيارة قبل الخروج إليها (أو لزيارة تمت)، وتعديل موعدها ومن يخرج إليها. العقد لا يتغيّر بعد الإضافة. */
@Component({
  selector: 'app-visit-form-dialog',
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
  template: `
    <app-modal size="lg" [heading]="visit() ? 'تعديل الزيارة' : 'زيارة جديدة'" [subheading]="visit()?.document?.number ?? (contract() ? contractLabel(contract()!) : '')" [busy]="saving()" (closed)="closed.emit()">
      <form [formGroup]="form" (ngSubmit)="save()">
        <div class="modal-body form-stack">
          <app-alert [message]="error()" />
          <section class="form-section">
            <h3>الموعد</h3>
            <div class="form-grid-2">
              @if (!visit() && !contract()) {
                <label class="form-field full"><span class="form-label">العقد</span>
                  <app-select formControlName="contractId" [searchWith]="contracts.search" placeholder="ابحث برقم العقد أو موضوعه أو المشروع" />
                  @if (shown('contractId')) { <small class="form-error">اختر عقداً موقّعاً</small> }</label>
              }
              <label class="form-field"><span class="form-label">نوع الزيارة</span>
                <app-select formControlName="visitType">@for (t of types(); track t.value) { <option [ngValue]="t.value">{{ t.name }}</option> }</app-select></label>
              <label class="form-field"><span class="form-label">تاريخ الخروج ووقته</span>
                <app-date-input type="datetime-local" formControlName="plannedAt" />
                @if (shown('plannedAt')) { <small class="form-error">أدخل التاريخ والوقت</small> }
                @else { <small class="hint">يُقبل موعد ماضٍ لزيارة تمت ولم تُسجَّل.</small> }</label>
              <label class="form-field"><span class="form-label">المصدر</span>
                <app-select formControlName="source">@for (s of sources(); track s.value) { <option [ngValue]="s.value">{{ s.name }}</option> }</app-select></label>
              <label class="form-field"><span class="form-label">الرقم على الورقة <small class="hint">(اختياري)</small></span><input autocomplete="off" formControlName="paperNumber" maxlength="50" dir="auto"></label>
              <label class="form-field full"><span class="form-label">الغرض من الزيارة</span><textarea rows="2" formControlName="summary" maxlength="2000"></textarea></label>
            </div>
          </section>
          <app-people-fields heading="من يخرج إلى الزيارة" hint="الموظف منهم يصله إشعار بالتكليف وبتغيّر الموعد." [rows]="form.controls.people" [employees]="employees()" [saved]="visit()?.document?.people ?? []" [max]="maxPeople" />
        </div>
        <app-form-actions [busy]="saving()" [label]="visit() ? 'حفظ' : 'تسجيل الزيارة'" (dismissed)="closed.emit()" />
      </form>
    </app-modal>`,
  styleUrls: [
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/form-sections.scss',
  ],
})
export class VisitFormDialog implements OnInit {
  private service = inject(SupervisionVisitsService);
  private lookups = inject(SupervisionLookupsService);
  private toast = inject(ToastService);
  private host = inject<ElementRef<HTMLElement>>(ElementRef);
  private orgWide = inject(SupervisionAccess).can().orgWide;

  /** null = زيارة جديدة */
  visit = input<SupervisionVisit | null>(null);
  /** العقد المفتوحة صفحته؛ بلا عقد يُختار */
  contract = input<SupervisionContract | null>(null);
  saved = output<SupervisionVisit>();
  closed = output<void>();

  readonly maxPeople = MAX_PEOPLE;
  contractLabel = contractLabel;
  types = this.lookups.enum('visitType');
  sources = this.lookups.enum('documentSource');
  contracts = new ContractPicker();
  employees = signal<SupervisionEmployee[]>([]);
  saving = signal(false);
  error = signal('');
  form = new FormGroup({
    contractId: new FormControl(0, { nonNullable: true, validators: Validators.min(1) }),
    visitType: new FormControl<number>(VisitType.Periodic, { nonNullable: true }),
    source: new FormControl<number>(DocumentSource.Administration, { nonNullable: true }),
    plannedAt: new FormControl('', { nonNullable: true, validators: Validators.required }),
    paperNumber: new FormControl('', { nonNullable: true }),
    summary: new FormControl('', { nonNullable: true }),
    people: new FormArray<PersonForm>([], Validators.minLength(1)),
  });

  constructor() {
    this.form.controls.contractId.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe((id) => this.loadEmployees(this.contracts.find(id)?.branchId));
  }

  ngOnInit() {
    const visit = this.visit();
    const c = this.form.controls;
    if (visit) {
      const d = visit.document;
      d.people.forEach((p) => c.people.push(personForm(p), { emitEvent: false }));
      c.contractId.reset(d.contract?.id ?? 0, { emitEvent: false });
      this.form.patchValue(
        {
          visitType: visit.visitType,
          source: d.source,
          plannedAt: visit.plannedAt.slice(0, 16),
          paperNumber: d.paperNumber ?? '',
          summary: d.summary ?? '',
        },
        { emitEvent: false },
      );
      this.form.updateValueAndValidity();
      this.loadEmployees(d.branchId);
      return;
    }
    c.people.push(personForm(), { emitEvent: false });
    const contract = this.contract();
    c.contractId.reset(contract?.id ?? 0, { emitEvent: false });
    this.form.updateValueAndValidity();
    if (contract || !this.orgWide) this.loadEmployees(contract?.branchId);
  }

  shown(name: Exclude<keyof typeof this.form.controls, 'people'>) {
    const control = this.form.controls[name];
    return control.touched && control.invalid;
  }

  save() {
    if (this.saving() || !formReady(this.form, this.host)) return;
    const visit = this.visit();
    const v = this.form.getRawValue();
    const body = {
      contractId: v.contractId,
      visitType: v.visitType,
      source: v.source,
      plannedAt: v.plannedAt,
      paperNumber: v.paperNumber.trim() || null,
      summary: v.summary.trim() || null,
      people: peopleValue(this.form.controls.people),
      rowVersion: visit?.document.rowVersion ?? null,
    };
    const call = visit ? this.service.update(visit.document.id, body) : this.service.create(body);
    trackRequest(call, this.saving, this.error, (saved) => {
      this.toast.success(visit ? 'حُفظ التعديل' : `سُجّلت الزيارة ${saved.document.number}`, 'save');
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
