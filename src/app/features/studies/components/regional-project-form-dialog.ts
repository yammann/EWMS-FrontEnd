import { Component, OnInit, inject, input, output, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { AppPermission } from '@core/constants/access';
import { orEmpty } from '@core/http/or-empty';
import { AuthService } from '@core/services/auth.service';
import { localDateInput } from '@core/utils/format';
import { Alert } from '@shared/ui/alert';
import { FormActions } from '@shared/ui/form-actions';
import { Modal } from '@shared/ui/modal';
import { SearchSelect, SelectOption } from '@shared/ui/search-select';
import { trackRequest } from '@shared/ui/track-request';
import { StudyLookupsService } from '../data-access/study-lookups.service';
import { StudyProjectsService } from '../data-access/study-projects.service';
import { CoordinationHead, StudyProject, StudyRequest } from '../data-access/studies.models';
import { optional } from '../utils/form-rows';

/**
 * إحالة طلب معتمد لفرع جغرافي إلى فرعه: ينشئ مشروع التنسيق والمتابعة مباشرةً (بلا تكليف ولا رد ولا ديوان ولا أمر بدء).
 * رقم أرشيف ديوان الإدارة يُطلب هنا إن خلا منه الطلب (لازم لكود المشروع). مدير المشروع رئيس قسم التنسيق والارتباط.
 */
@Component({
  selector: 'app-study-regional-project-form-dialog',
  imports: [SearchSelect, SelectOption, ReactiveFormsModule, Modal, Alert, FormActions],
  styleUrls: ['../../../shared/styles/data-tools.scss', './study-form.scss'],
  template: `
    <app-modal heading="إحالة إلى الفرع" [subheading]="'الطلب ' + request().requestNumber + ' — ' + request().studyBranchName" [busy]="saving()" (closed)="closed.emit()">
      <form [formGroup]="form" (ngSubmit)="save()">
        <div class="modal-body form-stack">
          <app-alert [message]="error()" />
          @if (missing()) { <p class="alert alert-warning" role="status">{{ missing() }}</p> }
          @if (noHeads()) { <p class="alert alert-warning" role="status">لا رئيس لقسم التنسيق والارتباط: امنح صاحبه صلاحية «توقيع بصفة التنسيق والارتباط» وعيّن له قسماً.</p> }
          <div class="form-grid-2">
            <label class="form-field full"><span class="form-label">اسم المشروع</span><input formControlName="name" maxlength="200">
              @if (form.controls.name.touched && form.controls.name.invalid) { <small class="form-error">اسم المشروع مطلوب</small> }</label>
            <label class="form-field"><span class="form-label">تاريخ الإحالة</span><input type="date" formControlName="referralDate">
              <small class="hint">سنته تدخل في كود المشروع، وهو بدء المشروع الفعلي.</small></label>
            <label class="form-field"><span class="form-label">مدير المشروع</span>
              <app-select formControlName="managerUserId">
                <option [ngValue]="0">— رئيس التنسيق والارتباط (تلقائياً) —</option>
                @for (e of heads(); track e.id) { <option [ngValue]="e.id">{{ e.fullName }}{{ e.departmentName ? ' — ' + e.departmentName : '' }}</option> }
              </app-select>
              <small class="hint">رئيس قسم التنسيق والارتباط حصراً.</small></label>
            <label class="form-field"><span class="form-label">بدء الدراسة المخطط</span><input type="date" formControlName="plannedStartDate"></label>
            <label class="form-field"><span class="form-label">نهاية الدراسة المخططة</span><input type="date" formControlName="plannedEndDate">
              @if (form.hasError('range')) { <small class="form-error">النهاية قبل البداية</small> }</label>
            @if (!request().adminArchiveNumber) {
              <label class="form-field"><span class="form-label">رقم أرشيف ديوان الإدارة</span><input formControlName="adminArchiveNumber" maxlength="50">
                <small class="hint">الطلب بلا رقم، وهو لازم لكود المشروع.</small></label>
            }
          </div>
        </div>
        <app-form-actions [busy]="saving()" [disabled]="form.invalid" label="إحالة" busyLabel="جارٍ الإحالة…" (dismissed)="closed.emit()" />
      </form>
    </app-modal>
  `
})
export class StudyRegionalProjectFormDialog implements OnInit {
  private service = inject(StudyProjectsService);
  private lookups = inject(StudyLookupsService);

  /** طلب معتمد لفرع دراسة بمسار التنسيق */
  request = input.required<StudyRequest>();
  saved = output<StudyProject>();
  closed = output<void>();

  saving = signal(false);
  error = signal('');
  missing = signal('');
  heads = signal<CoordinationHead[]>([]);
  noHeads = signal(false);
  private orgWide = inject(AuthService).hasPermission(AppPermission.ViewOrganizationDashboard);

  form = inject(FormBuilder).nonNullable.group({
    name: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(200)]],
    referralDate: [localDateInput(), Validators.required],
    plannedStartDate: [localDateInput(), Validators.required],
    plannedEndDate: ['', Validators.required],
    managerUserId: [0],
    adminArchiveNumber: ['', Validators.maxLength(50)]
  }, { validators: group => {
    const a = group.get('plannedStartDate')?.value, b = group.get('plannedEndDate')?.value;
    return a && b && b < a ? { range: true } : null;
  } });

  ngOnInit() {
    const r = this.request();
    if (!r.adminArchiveNumber) this.form.controls.adminArchiveNumber.addValidators([Validators.required, Validators.pattern(/\S/)]);
    this.form.controls.adminArchiveNumber.updateValueAndValidity();
    let failed = false;
    this.lookups.coordinationHeads(this.orgWide ? r.branchId : null)
      .pipe(orEmpty(() => { failed = true; this.missing.set('تعذّر تحميل رؤساء التنسيق — يحدّد الخادم المدير.'); }))
      .subscribe(list => {
        this.heads.set(list);
        this.noHeads.set(!failed && !list.length);
        if (list.length === 1) this.form.controls.managerUserId.setValue(list[0].id);
      });
  }

  save() {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.saving()) return;
    const v = this.form.getRawValue();
    const call = this.service.createRegional({
      requestId: this.request().id, name: v.name.trim(), referralDate: v.referralDate,
      plannedStartDate: v.plannedStartDate, plannedEndDate: v.plannedEndDate,
      managerUserId: v.managerUserId || null, adminArchiveNumber: optional(v.adminArchiveNumber)
    });
    trackRequest(call, this.saving, this.error, saved => this.saved.emit(saved));
  }
}
