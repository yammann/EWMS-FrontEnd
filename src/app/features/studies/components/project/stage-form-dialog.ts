import { Component, OnInit, computed, inject, input, output, signal } from '@angular/core';
import {
  AbstractControl,
  FormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { Alert } from '@shared/ui/alert';
import { FormActions } from '@shared/ui/form-actions';
import { Modal } from '@shared/ui/modal';
import { trackRequest } from '@shared/ui/track-request';
import { StudyProjectsService } from '../../data-access/study-projects.service';
import {
  ProjectStage,
  StudyProject,
  StudyQualityPhase,
  StudyStageInput,
  StudyTrack,
} from '../../data-access/studies.models';
import { dateOnly } from '../../utils/document-meta';
import { endDateLockHint, endDateLocked } from '../../utils/end-date';
import { inVersion } from '../../utils/project-steps';
import { budgetHint, exceedsBudget, weightBudget } from '../../utils/weights';
import { SearchSelect, SelectOption } from '@shared/ui/search-select';

import { DateInput } from '@shared/ui/date-input';
/** وزن مقترح لمرحلة جديدة (أو المتاح إن كان أقل) */
const DEFAULT_WEIGHT = 10;
const sameName = (a: string, b: string) =>
  a.trim().toLocaleLowerCase('ar') === b.trim().toLocaleLowerCase('ar');

/**
 * مرحلة عمل في المشروع: اسمها يكتبه من يضيفها (لا أنواع مراحل ثابتة، فريد في المشروع)، ووزنها في نسبة المشروع،
 * وتواريخها المخططة، والقسم المسؤول عنها. مراحل المستندات يُنشئها النظام مع المشروع ولا تُعدَّل هنا.
 * القسم المسؤول: مرحلة الجودة (المشروع عند ضبط الجودة) لقسم ضبط الجودة، ومرحلة عمل الفرع الجغرافي للتنسيق والارتباط
 * (يملؤهما الخادم)، ومرحلة عمل المركزية من الأقسام المشاركة.
 * الوزن: مجموع أوزان المراحل لا يتجاوز 100%. ونهاية مخططة محددة تُعدَّل بسبب من زر «تعديل النهاية» لا من هنا (2026-12-20).
 * التحرير: الاسم قابل للتعديل، والحالة «لم تبدأ/قيد التنفيذ» فقط (الإغلاق بإجرائه).
 */
@Component({
  selector: 'app-study-stage-form-dialog',
  imports: [DateInput, SearchSelect, SelectOption, ReactiveFormsModule, Modal, Alert, FormActions],
  styleUrls: ['../../../../shared/styles/data-tools.scss', '../../styles/study-form.scss'],
  template: `
    <app-modal [heading]="(stage() ? 'تعديل المرحلة' : 'إضافة مرحلة') + (qualityStage() ? ' جودة' : '')" [subheading]="project().code" [busy]="saving()" (closed)="closed.emit()">
      <form [formGroup]="form" (ngSubmit)="save()">
        <div class="modal-body form-stack">
          <app-alert [message]="error()" />
          <div class="form-grid-2">
            <label class="form-field full"><span class="form-label">اسم المرحلة</span>
              <input autocomplete="off" formControlName="name" maxlength="200" placeholder="مثال: التصميم المعماري الأولي">
              @if (form.controls.name.touched && form.controls.name.hasError('required')) { <small class="form-error">اكتب اسم المرحلة</small> }
              @if (form.controls.name.hasError('duplicate')) { <small class="form-error">في المشروع مرحلة بهذا الاسم</small> }
              @if (stage()?.isQualityReport) { <small class="hint">مرحلة إلزامية: اسمها ثابت ولا تُحذف.</small> }</label>
            <label class="form-field"><span class="form-label">الوزن في نسبة المشروع</span><input autocomplete="off" type="number" formControlName="weight" min="0" step="any">
              @if (form.controls.weight.hasError('budget')) { <small class="form-error">مجموع أوزان المراحل لا يتجاوز 100%. {{ weightHint() }}</small> }
              @else { <small class="hint">{{ weightHint() || 'حصّتها من إنجاز المشروع، ومجموع أوزان المراحل لا يتجاوز 100%' }}</small> }</label>
            <label class="form-field"><span class="form-label">القسم المسؤول</span>
              @if (fixedDepartment(); as fixed) {
                <input autocomplete="off" [value]="fixed.name" disabled>
                <small class="hint">{{ fixed.hint }}</small>
              } @else {
                <app-select formControlName="responsibleDepartmentId">
                  <option [ngValue]="0">— بلا —</option>
                  @for (d of project().departments; track d.departmentId) { <option [ngValue]="d.departmentId">{{ d.departmentName }}</option> }
                </app-select>
              }</label>
            <label class="form-field"><span class="form-label">بدء مخطط</span><app-date-input formControlName="plannedStartDate" /></label>
            <label class="form-field"><span class="form-label">نهاية مخططة</span><app-date-input formControlName="plannedEndDate" />
              @if (form.hasError('range')) { <small class="form-error">النهاية قبل البداية</small> }
              @if (endLocked()) { <small class="hint">{{ endLockHint() }}</small> }</label>
            @if (stage()) {
              <label class="form-field"><span class="form-label">بدء فعلي</span><app-date-input formControlName="actualStartDate" /></label>
              <label class="form-field"><span class="form-label">الحالة</span>
                <app-select formControlName="status"><option [ngValue]="1">لم تبدأ</option><option [ngValue]="2">قيد التنفيذ</option></app-select></label>
            }
          </div>
        </div>
        <app-form-actions [busy]="saving()" [disabled]="form.invalid" label="حفظ" busyLabel="جارٍ الحفظ…" (dismissed)="closed.emit()" />
      </form>
    </app-modal>
  `,
})
export class StudyStageFormDialog implements OnInit {
  private service = inject(StudyProjectsService);
  private fb = inject(FormBuilder);

  project = input.required<StudyProject>();
  /** null = مرحلة جديدة */
  stage = input<ProjectStage | null>(null);
  saved = output<ProjectStage>();
  closed = output<void>();

  saving = signal(false);
  error = signal('');
  regional = computed(() => this.project().track === StudyTrack.Coordination);
  /** مرحلة جودة: المرحلة المعدّلة منها، أو المشروع عند ضبط الجودة (فالإضافة تضيف مرحلة جودة) */
  qualityStage = computed(
    () =>
      this.stage()?.isQualityControl ??
      this.project().qualityPhase === StudyQualityPhase.QualityControl,
  );
  /** اسم قسم التنسيق في مشروع جغرافي: قسم المرحلة المعدّلة، أو قسمه المشارك الوحيد إن كان وحيداً */
  coordinationName = computed(
    () =>
      this.stage()?.responsibleDepartmentName ??
      (this.project().departments.length === 1
        ? this.project().departments[0].departmentName
        : 'التنسيق والارتباط'),
  );
  /**
   * القسم المسؤول الثابت (يملؤه الخادم إن تُرك فارغاً): مرحلة الجودة لقسم ضبط الجودة، ومرحلة عمل المشروع الجغرافي
   * للتنسيق والارتباط؛ null = يُختار من الأقسام المشاركة (مرحلة عمل في المركزية)
   */
  fixedDepartment = computed<{ name: string; hint: string } | null>(() =>
    this.qualityStage()
      ? {
          name: this.stage()?.responsibleDepartmentName ?? 'ضبط الجودة',
          hint: 'مراحل خطوة ضبط الجودة يتولاها قسم ضبط الجودة، وتبقى آخر المراحل',
        }
      : this.regional()
        ? {
            name: this.coordinationName(),
            hint: 'مراحل مشروع الفرع الجغرافي يتولاها التنسيق والارتباط',
          }
        : null,
  );

  /** أوزان المراحل الأخرى كما يحسبها الخادم: العمل والجودة معاً من إصدار المرحلة نفسها (والجديدة من إصدار المشروع) */
  private budget = computed(() => {
    const p = this.project(),
      s = this.stage(),
      version = s ? s.projectVersion : p.version;
    return weightBudget(
      p.stages.filter((x) => x.id !== s?.id && inVersion(x, version)).map((x) => x.weight),
    );
  });
  /** المتاح يُعرض لمن يرى مراحل المشروع كلها؛ وغيره يصله في رسالة الخادم إن تجاوزه */
  weightHint = computed(() => (this.project().canViewFull ? budgetHint(this.budget()) : ''));
  /** الصفر مقبول دائماً، ويُفحص عند إنشاء النموذج قبل أن يصل المشروع (input) */
  private weightFits = (c: AbstractControl): ValidationErrors | null =>
    c.value > 0 && exceedsBudget(c.value, this.budget(), this.stage()?.weight)
      ? { budget: true }
      : null;
  endLocked = computed(() => endDateLocked(this.stage()));
  endLockHint = computed(() => endDateLockHint(this.stage()));

  /** الاسم فريد في المشروع (يتحقق الخادم أيضاً) */
  private uniqueName = (c: AbstractControl): ValidationErrors | null => {
    const name = (c.value as string) ?? '';
    if (!name.trim()) return null;
    const self = this.stage()?.id;
    return this.project().stages.some((s) => s.id !== self && sameName(s.name, name))
      ? { duplicate: true }
      : null;
  };

  form = this.fb.nonNullable.group(
    {
      name: [
        '',
        [Validators.required, Validators.pattern(/\S/), Validators.maxLength(200), this.uniqueName],
      ],
      weight: [0, [Validators.required, Validators.min(0), this.weightFits]],
      responsibleDepartmentId: [0],
      plannedStartDate: [''],
      plannedEndDate: [''],
      actualStartDate: [''],
      status: [1 as 1 | 2],
    },
    {
      validators: (group) => {
        const a = group.get('plannedStartDate')?.value,
          b = group.get('plannedEndDate')?.value;
        return a && b && b < a ? { range: true } : null;
      },
    },
  );

  ngOnInit() {
    const s = this.stage();
    if (s) {
      this.form.patchValue({
        name: s.name,
        weight: s.weight,
        responsibleDepartmentId: s.responsibleDepartmentId ?? 0,
        plannedStartDate: dateOnly(s.plannedStartDate),
        plannedEndDate: dateOnly(s.plannedEndDate),
        actualStartDate: dateOnly(s.actualStartDate),
        status: s.status === 2 ? 2 : 1,
      });
      // مرحلة «تقرير ضبط الجودة» الإلزامية: اسمها ثابت (يُرسل كما هو)
      if (s.isQualityReport) this.form.controls.name.disable();
      if (this.endLocked()) this.form.controls.plannedEndDate.disable();
    } else {
      this.form.controls.weight.setValue(Math.min(DEFAULT_WEIGHT, this.budget().available));
    }
  }

  save() {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.saving()) return;
    const v = this.form.getRawValue();
    const s = this.stage();
    const body: StudyStageInput = {
      projectId: this.project().id,
      name: v.name.trim(),
      weight: v.weight,
      plannedStartDate: v.plannedStartDate || null,
      plannedEndDate: v.plannedEndDate || null,
      // مرحلة جودة أو عمل جغرافي: فارغ = يملؤه الخادم (قسم ضبط الجودة أو التنسيق والارتباط)؛ التعديل يعيد القسم المحفوظ
      responsibleDepartmentId: v.responsibleDepartmentId || null,
      ...(s
        ? { actualStartDate: v.actualStartDate || null, status: v.status, rowVersion: s.rowVersion }
        : {}),
    };
    const call = s ? this.service.updateStage(s.id, body) : this.service.createStage(body);
    trackRequest(call, this.saving, this.error, (saved) => this.saved.emit(saved));
  }
}
