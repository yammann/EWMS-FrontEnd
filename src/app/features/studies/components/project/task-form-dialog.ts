import { Component, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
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
  StageTask,
  StageTaskInput,
  StudyProject,
  StudyTaskTarget,
  TASK_TARGETS,
} from '../../data-access/studies.models';
import { dateOnly } from '../../utils/document-meta';
import { endDateLockHint, endDateLocked } from '../../utils/end-date';
import { optional } from '../../utils/form-rows';
import { budgetHint, exceedsBudget, weightBudget } from '../../utils/weights';
import { SearchSelect, SelectOption } from '@shared/ui/search-select';

import { DateInput } from '@shared/ui/date-input';
/** وزن مقترح لمهمة جديدة (أو المتاح إن كان أقل) */
const DEFAULT_WEIGHT = 10;

/**
 * مهمة في مرحلة: توجَّه إلى قسم مشارك، أو مكتب من قسم مشارك، أو عضو في الفريق (جهة واحدة فقط).
 * الاختيارات من تفاصيل المشروع نفسها (الأقسام ومكاتبها وأعضاؤها) فلا تحتاج قوائم الهيكل، وتقتصر على القسم المسؤول عن المرحلة
 * (قسمه ومكاتبه وأعضاؤه) إن كان لها قسم مسؤول — كما يشترط الخادم؛ ومرحلة ضبط الجودة تُسند إلى أي قسم مشارك أو عضو في الفريق.
 * تحديث نسبة الإنجاز للمكلَّف وحده من نافذته (TaskProgressDialog).
 * الوزن: مجموع أوزان مهام المرحلة لا يتجاوز 100%. ونهاية مخططة محددة تُعدَّل بسبب من زر «تعديل النهاية» لا من هنا (2026-12-20).
 */
@Component({
  selector: 'app-study-task-form-dialog',
  imports: [DateInput, SearchSelect, SelectOption, ReactiveFormsModule, Modal, Alert, FormActions],
  styleUrls: ['../../../../shared/styles/data-tools.scss', '../../styles/study-form.scss'],
  templateUrl: './task-form-dialog.html',
})
export class StudyTaskFormDialog implements OnInit {
  private service = inject(StudyProjectsService);
  private fb = inject(FormBuilder);

  project = input.required<StudyProject>();
  stage = input.required<ProjectStage>();
  /** null = مهمة جديدة */
  task = input<StageTask | null>(null);
  /** مهام المرحلة التي يراها المستخدم (لحساب المتاح من وزنها) */
  tasks = input<readonly StageTask[]>([]);
  saved = output<StageTask>();
  closed = output<void>();

  targets = TASK_TARGETS;
  saving = signal(false);
  error = signal('');

  private budget = computed(() =>
    weightBudget(
      this.tasks()
        .filter((t) => t.id !== this.task()?.id)
        .map((t) => t.weight),
    ),
  );
  /** المتاح يُعرض لمن تصله مهام المرحلة كلها؛ وغيره يرى المتاح في رسالة الخادم إن تجاوزه */
  weightHint = computed(() =>
    this.tasks().length >= this.stage().tasksTotal ? budgetHint(this.budget()) : '',
  );
  private weightFits = (c: AbstractControl): ValidationErrors | null =>
    exceedsBudget(c.value, this.budget(), this.task()?.weight) ? { budget: true } : null;
  endLocked = computed(() => endDateLocked(this.task()));
  endLockHint = computed(() => endDateLockHint(this.task()));

  form = this.fb.nonNullable.group(
    {
      title: ['', [Validators.required, Validators.maxLength(200)]],
      description: [''],
      targetType: [StudyTaskTarget.Department as StudyTaskTarget],
      departmentId: [0],
      officeDepartmentId: [0],
      officeId: [0],
      assigneeUserId: [0],
      weight: [0, [Validators.required, Validators.min(0), this.weightFits]],
      plannedStartDate: [''],
      plannedEndDate: [''],
    },
    {
      validators: (group) => {
        const a = group.get('plannedStartDate')?.value,
          b = group.get('plannedEndDate')?.value;
        return a && b && b < a ? { range: true } : null;
      },
    },
  );

  private values = toSignal(this.form.valueChanges, { initialValue: this.form.getRawValue() });
  target = computed(() => this.values().targetType ?? StudyTaskTarget.Department);
  /**
   * القسم المسؤول عن المرحلة يقسّم مرحلته إلى مهام لقسمه ومكاتبه وموظفيه، فلا تُعرض غيره إلا إن كانت المرحلة بلا قسم مسؤول.
   * مرحلة ضبط الجودة مستثناة: يُسند قسم الجودة مهامها إلى أي قسم مشارك أو مكتب منه أو عضو في الفريق (لطلب التصحيح منهم).
   */
  scoped = computed(() => !!this.stage().responsibleDepartmentId && !this.stage().isQualityControl);
  /** الأقسام المعروضة: القسم المسؤول وحده (إن كان مشاركاً)، وعند تعديل مهمة مسندة لقسم آخر يبقى ذلك القسم كي لا تضيع قيمتها */
  departments = computed(() => {
    const all = this.project().departments;
    if (!this.scoped()) return all;
    const keep = new Set([this.stage().responsibleDepartmentId, ...this.taskDepartmentIds()]);
    return all.filter((d) => keep.has(d.departmentId));
  });
  offices = computed(
    () =>
      this.project().departments.find((d) => d.departmentId === this.values().officeDepartmentId)
        ?.offices ?? [],
  );
  members = computed(() =>
    this.departments().flatMap((d) =>
      d.members.map((m) => ({ ...m, department: d.departmentName })),
    ),
  );
  /** أقسام الهدف الحالي للمهمة المعدَّلة (قسمها أو قسم مكتبها أو قسم موظفها) */
  private taskDepartmentIds = computed(() => {
    const t = this.task();
    if (!t) return [];
    return this.project()
      .departments.filter(
        (d) =>
          d.departmentId === t.departmentId ||
          d.offices.some((o) => o.id === t.officeId) ||
          d.members.some((m) => m.userId === t.assigneeUserId),
      )
      .map((d) => d.departmentId);
  });
  /** الجهة المطلوبة لنوع الهدف المختار مملوءة */
  targetChosen = computed(() => {
    const v = this.values();
    return this.target() === 1
      ? !!v.departmentId
      : this.target() === 2
        ? !!v.officeId
        : !!v.assigneeUserId;
  });

  ngOnInit() {
    const t = this.task();
    if (!t) {
      this.form.controls.weight.setValue(Math.min(DEFAULT_WEIGHT, this.budget().available));
      // مهمة جديدة: القسم المسؤول عن المرحلة معبّأ مسبقاً (وحده إن كان الخيار الوحيد)؛ مرحلة الجودة تُترك ليختار القسم المقصود
      const resp = this.stage().responsibleDepartmentId;
      if (resp && this.scoped() && this.departments().some((d) => d.departmentId === resp))
        this.form.patchValue({ departmentId: resp, officeDepartmentId: resp });
      return;
    }
    const officeDepartment = t.officeId
      ? (this.project().departments.find((d) => d.offices.some((o) => o.id === t.officeId))
          ?.departmentId ?? 0)
      : 0;
    this.form.patchValue({
      title: t.title,
      description: t.description ?? '',
      targetType: t.targetType,
      departmentId: t.departmentId ?? 0,
      officeDepartmentId: officeDepartment,
      officeId: t.officeId ?? 0,
      assigneeUserId: t.assigneeUserId ?? 0,
      weight: t.weight,
      plannedStartDate: dateOnly(t.plannedStartDate),
      plannedEndDate: dateOnly(t.plannedEndDate),
    });
    // مهمة «رفع تقرير ضبط الجودة» الإلزامية: عنوانها ثابت (يُرسل كما هو)
    if (t.isQualityReport) this.form.controls.title.disable();
    if (this.endLocked()) this.form.controls.plannedEndDate.disable();
  }

  save() {
    this.form.markAllAsTouched();
    if (this.form.invalid || !this.targetChosen() || this.saving()) return;
    const v = this.form.getRawValue();
    const t = this.task();
    const body: StageTaskInput = {
      stageId: this.stage().id,
      targetType: v.targetType,
      departmentId: v.targetType === 1 ? v.departmentId : null,
      officeId: v.targetType === 2 ? v.officeId : null,
      assigneeUserId: v.targetType === 3 ? v.assigneeUserId : null,
      title: v.title.trim(),
      description: optional(v.description),
      plannedStartDate: v.plannedStartDate || null,
      plannedEndDate: v.plannedEndDate || null,
      weight: v.weight,
      rowVersion: t?.rowVersion ?? null,
    };
    const call = t ? this.service.updateTask(t.id, body) : this.service.createTask(body);
    trackRequest(call, this.saving, this.error, (saved) => this.saved.emit(saved));
  }
}
