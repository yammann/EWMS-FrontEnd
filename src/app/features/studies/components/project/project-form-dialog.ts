import { Component, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { AppPermission } from '@core/constants/access';
import { orEmpty } from '@core/http/or-empty';
import { AuthService } from '@core/services/auth.service';
import { Alert } from '@shared/ui/alert';
import { FormActions } from '@shared/ui/form-actions';
import { Modal } from '@shared/ui/modal';
import { trackRequest } from '@shared/ui/track-request';
import { StudyLookupsService } from '../../data-access/study-lookups.service';
import { StudyProjectsService } from '../../data-access/study-projects.service';
import {
  EDITABLE_PROJECT_STATUSES,
  StudyEmployee,
  StudyProject,
  StudyProjectInput,
  StudyProjectStatus,
  StudyStartOrder,
  StudyTrack,
} from '../../data-access/studies.models';
import { dateOnly } from '../../utils/document-meta';
import { endDateLockHint, endDateLocked } from '../../utils/end-date';
import { optional } from '../../utils/form-rows';
import {
  OUTSIDE_MANAGER,
  OUTSIDE_MANAGER_HINT,
  OUTSIDE_MANAGER_OPTION,
  managerChoice,
  managerPayload,
  outsideManagerNeedsName,
} from '../../utils/external-manager';
import { SearchSelect, SelectOption } from '@shared/ui/search-select';

import { DateInput } from '@shared/ui/date-input';
/**
 * مشروع الدراسة: الأصل أن يُنشئه الخادم عند اعتماد أمر البدء، وهذا إنشاؤه اليدوي حين يتعذّر ذلك أو للأوامر الأقدم
 * (الاسم، تواريخ التخطيط، وكوده إن لم يكن للتكليف كود)،
 * ويُعدَّل اسمه وتواريخه ومديره وحالته (جارٍ/معلّق). الإكمال والإلغاء بإجراءاتهما من صفحة المشروع.
 * المدير موظف نشط من فرع المشروع، أو «من خارج النظام» باسمه (التعديل فقط؛ الإنشاء يأخذ مدير أمر البدء).
 */
@Component({
  selector: 'app-study-project-form-dialog',
  imports: [DateInput, SearchSelect, SelectOption, ReactiveFormsModule, Modal, Alert, FormActions],
  styleUrls: ['../../../../shared/styles/data-tools.scss', '../../styles/study-form.scss'],
  template: `
    <app-modal [heading]="project() ? 'تعديل المشروع' : 'إنشاء مشروع من أمر البدء'" [subheading]="subheading()" [busy]="saving()" (closed)="closed.emit()">
      <form [formGroup]="form" (ngSubmit)="save()">
        <div class="modal-body form-stack">
          <app-alert [message]="error()" />
          @if (missing()) { <p class="alert alert-warning" role="status">{{ missing() }}</p> }
          <div class="form-grid-2">
            <label class="form-field full"><span class="form-label">اسم المشروع</span><input autocomplete="off" formControlName="name" maxlength="200">
              @if (form.controls.name.touched && form.controls.name.invalid) { <small class="form-error">اسم المشروع مطلوب</small> }</label>
            @if (needsCode()) {
              <label class="form-field"><span class="form-label">كود المشروع</span><input autocomplete="off" formControlName="code" maxlength="50" dir="ltr">
                @if (form.controls.code.touched && form.controls.code.invalid) { <small class="form-error">التكليف بلا كود: اكتب كود المشروع</small> }</label>
            }
            <label class="form-field"><span class="form-label">بدء الدراسة المخطط</span><app-date-input formControlName="plannedStartDate" /></label>
            <label class="form-field"><span class="form-label">نهاية الدراسة المخططة</span><app-date-input formControlName="plannedEndDate" />
              @if (form.hasError('range')) { <small class="form-error">النهاية قبل البداية</small> }
              @if (endLocked()) { <small class="hint">{{ endLockHint() }}</small> }</label>
            <label class="form-field"><span class="form-label">منسق المشروع</span>
              <app-select formControlName="managerUserId">
                <option [ngValue]="0">{{ project() ? '— بلا تغيير —' : '— منسق أمر البدء —' }}</option>
                @if (project()) { <option [ngValue]="outsideValue">{{ outsideOption }}</option> }
                @for (e of employees(); track e.id) { <option [ngValue]="e.id">{{ e.fullName }}{{ e.departmentName ? ' — ' + e.departmentName : '' }}</option> }
              </app-select></label>
            @if (outside()) {
              <label class="form-field"><span class="form-label">اسم منسق المشروع (من خارج النظام)</span>
                <input autocomplete="off" formControlName="externalManagerName" maxlength="200" placeholder="الاسم الثلاثي">
                @if (form.hasError('outsideName') && form.controls.externalManagerName.touched) { <small class="form-error">اكتب اسم منسق المشروع</small> }
                @else { <small class="hint">{{ outsideHint }}</small> }</label>
            }
            @if (project()) {
              <label class="form-field"><span class="form-label">الحالة</span>
                <app-select formControlName="status">@for (s of statuses; track s.value) { <option [ngValue]="s.value">{{ s.label }}</option> }</app-select></label>
            }
          </div>
        </div>
        <app-form-actions [busy]="saving()" [disabled]="form.invalid" label="حفظ" busyLabel="جارٍ الحفظ…" (dismissed)="closed.emit()" />
      </form>
    </app-modal>
  `,
})
export class StudyProjectFormDialog implements OnInit {
  private service = inject(StudyProjectsService);
  private lookups = inject(StudyLookupsService);
  private fb = inject(FormBuilder);

  /** إنشاء: أمر البدء المعتمد */
  startOrder = input<StudyStartOrder | null>(null);
  /** تعديل: المشروع القائم */
  project = input<StudyProject | null>(null);
  saved = output<StudyProject>();
  closed = output<void>();

  statuses = EDITABLE_PROJECT_STATUSES;
  readonly outsideValue = OUTSIDE_MANAGER;
  readonly outsideOption = OUTSIDE_MANAGER_OPTION;
  readonly outsideHint = OUTSIDE_MANAGER_HINT;
  saving = signal(false);
  error = signal('');
  missing = signal('');
  employees = signal<Pick<StudyEmployee, 'id' | 'fullName' | 'departmentName'>[]>([]);
  private orgWide =
    inject(AuthService, { optional: true })?.hasPermission(
      AppPermission.ViewOrganizationDashboard,
    ) ?? false;

  needsCode = computed(() => !this.project() && !this.startOrder()?.projectCode);
  /** نهاية المشروع تُعدَّل بسبب من زر «تعديل النهاية» في صفحته لا من هنا (2026-12-20) */
  endLocked = computed(() => endDateLocked(this.project()));
  endLockHint = computed(() => endDateLockHint(this.project()));
  subheading = computed(
    () => this.project()?.code ?? 'أمر البدء ' + (this.startOrder()?.orderNumber ?? ''),
  );

  form = this.fb.nonNullable.group(
    {
      name: ['', [Validators.required, Validators.maxLength(200)]],
      code: [''],
      plannedStartDate: ['', Validators.required],
      plannedEndDate: ['', Validators.required],
      managerUserId: [0],
      status: [1 as StudyProjectStatus],
      /** اسم المدير حين يُختار «من خارج النظام» (-1) */
      externalManagerName: ['', Validators.maxLength(200)],
    },
    {
      validators: [
        (group) => {
          const a = group.get('plannedStartDate')?.value,
            b = group.get('plannedEndDate')?.value;
          return a && b && b < a ? { range: true } : null;
        },
        outsideManagerNeedsName('managerUserId', 'externalManagerName'),
      ],
    },
  );

  private managerValue = toSignal(this.form.controls.managerUserId.valueChanges, {
    initialValue: 0,
  });
  outside = computed(() => this.managerValue() === OUTSIDE_MANAGER);

  ngOnInit() {
    const p = this.project(),
      o = this.startOrder();
    if (p) {
      this.form.patchValue({
        name: p.name,
        plannedStartDate: dateOnly(p.plannedStartDate),
        plannedEndDate: dateOnly(p.plannedEndDate),
        status: p.status === 2 ? 2 : 1,
      });
      if (this.endLocked()) this.form.controls.plannedEndDate.disable();
      // مدير من خارج النظام يظهر مختاراً باسمه؛ الموظف يبقى «بلا تغيير»
      const manager = managerChoice(null, p.managerUserId ? null : p.externalManagerName);
      if (manager.userId)
        this.form.patchValue({ managerUserId: manager.userId, externalManagerName: manager.name });
    } else if (o) {
      this.form.patchValue({
        name: o.projectName ?? '',
        plannedStartDate: dateOnly(o.studyStartDate),
        plannedEndDate: dateOnly(o.studyDeadline),
      });
      if (this.needsCode()) this.form.controls.code.addValidators(Validators.required);
    }
    const branchId = p?.branchId ?? o?.branchId;
    if (branchId && (p?.track ?? o?.chain?.track) === StudyTrack.Coordination) {
      // منسق مشروع الفرع الجغرافي رئيس قسم التنسيق والارتباط فقط
      this.lookups
        .coordinationHeads(this.orgWide ? branchId : null)
        .pipe(orEmpty(() => this.missing.set('تعذّر تحميل رؤساء التنسيق — يبقى المنسق كما هو.')))
        .subscribe((list) => this.employees.set(list));
    } else if (branchId) {
      this.lookups
        .employees({ branchId })
        .pipe(orEmpty(() => this.missing.set('تعذّر تحميل موظفي الفرع — يبقى المنسق كما هو.')))
        .subscribe((list) => this.employees.set(list));
    }
  }

  save() {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.saving()) return;
    const v = this.form.getRawValue();
    const p = this.project();
    const body: StudyProjectInput = {
      // مشروع إحالة جغرافية قديم بلا أمر بدء: لا يُرسل الحقل
      ...(p
        ? p.startOrderId
          ? { startOrderId: p.startOrderId }
          : {}
        : { startOrderId: this.startOrder()!.id }),
      name: v.name.trim(),
      plannedStartDate: v.plannedStartDate,
      plannedEndDate: v.plannedEndDate,
      // موظف، أو اسم من خارج النظام (التعديل فقط)، أو لا شيء = بلا تغيير؛ الإنشاء يأخذ مدير أمر البدء
      ...(p
        ? managerFields(v.managerUserId, v.externalManagerName)
        : { managerUserId: v.managerUserId > 0 ? v.managerUserId : null }),
      ...(p ? { status: v.status, rowVersion: p.rowVersion } : { code: optional(v.code) }),
    };
    const call = p ? this.service.update(p.id, body) : this.service.create(body);
    trackRequest(call, this.saving, this.error, (saved) => this.saved.emit(saved));
  }
}

function managerFields(
  userId: number,
  name: string,
): Pick<StudyProjectInput, 'managerUserId' | 'externalManagerName'> {
  const m = managerPayload(userId, name);
  return { managerUserId: m.userId, externalManagerName: m.outsideName };
}
