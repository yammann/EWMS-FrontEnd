import { Component, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Alert } from '@shared/ui/alert';
import { FormActions } from '@shared/ui/form-actions';
import { Modal } from '@shared/ui/modal';
import { trackRequest } from '@shared/ui/track-request';
import { StudyProjectsService } from '../../data-access/study-projects.service';
import { StageTask, StudyTaskStatus, TASK_STATUSES } from '../../data-access/studies.models';
import { SearchSelect, SelectOption } from '@shared/ui/search-select';

/**
 * تحديث إنجاز مهمة (للمكلَّف أو مكتبه أو موظفي قسمه، علم canUpdateProgress): النسبة 0–100 والحالة.
 * تتبدّل الحالة تلقائياً مع النسبة (0 لم تبدأ، 100 منجزة، بينهما قيد التنفيذ) ويمكن تعديلها يدوياً.
 * لا رجوع (قرار المستخدم 2026-12-19): النسبة تزيد ولا تنقص عن المحفوظة، والحالة لا تعود إلى ما قبل الحالية.
 * أول تقدّم يحرّك مرحلة المهمة إلى «قيد التنفيذ»، والخادم يحسب نسبة المرحلة والمشروع من الأوزان.
 */
@Component({
  selector: 'app-study-task-progress-dialog',
  imports: [SearchSelect, SelectOption, ReactiveFormsModule, Modal, Alert, FormActions],
  styleUrls: ['../../../../shared/styles/data-tools.scss', '../../styles/study-form.scss'],
  template: `
    <app-modal heading="تحديث الإنجاز" [subheading]="task().title" [busy]="saving()" (closed)="closed.emit()">
      <form [formGroup]="form" (ngSubmit)="save()">
        <div class="modal-body form-stack">
          <app-alert [message]="error()" />
          <p class="context">{{ task().projectCode }} — {{ task().stageName }}، أسندها {{ task().assignedByName }}</p>
          @if (needsReport()) {
            <p class="alert alert-warning" role="status">تكتمل المهمة برفع تقرير ضبط الجودة (PDF) من صفحة المشروع، ولا تُنجَز يدوياً دونه.</p>
          }
          <label class="form-field"><span class="form-label">نسبة الإنجاز: <strong>{{ form.controls.progress.value }}%</strong></span>
            <!-- الشريط يبقى من 0 كي يطابق موضعه النسبة؛ السحب دون المحفوظة يُعاد إليها -->
            <input type="range" formControlName="progress" min="0" [max]="maxProgress()" step="5" (input)="slide()">
            <input autocomplete="off" type="number" formControlName="progress" [min]="minProgress()" [max]="maxProgress()" step="1" (input)="sync()" aria-label="نسبة الإنجاز">
            @if (form.hasError('needsReport')) { <small class="form-error">تكتمل المهمة برفع التقرير</small> }
            @else if (form.hasError('decrease')) { <small class="form-error">لا يمكن إنقاص نسبة الإنجاز عن {{ minProgress() }}%</small> }
            @else if (minProgress() > 0) { <small class="hint">يمكن زيادة النسبة فقط (المحفوظة {{ minProgress() }}%)</small> }</label>
          <label class="form-field"><span class="form-label">الحالة</span>
            <app-select formControlName="status">@for (s of statusOptions(); track s.value) { <option [ngValue]="s.value">{{ s.label }}</option> }</app-select></label>
        </div>
        <app-form-actions [busy]="saving()" [disabled]="form.invalid" label="حفظ" busyLabel="جارٍ الحفظ…" (dismissed)="closed.emit()" />
      </form>
    </app-modal>
  `,
})
export class StudyTaskProgressDialog implements OnInit {
  private service = inject(StudyProjectsService);
  private fb = inject(FormBuilder);

  task = input.required<StageTask>();
  saved = output<StageTask>();
  closed = output<void>();

  saving = signal(false);
  error = signal('');

  /** مهمة «رفع تقرير ضبط الجودة» بلا تقرير بعد: كل نسبة دون الإنجاز مسموحة، والإنجاز برفع التقرير فقط */
  needsReport = computed(() => !!this.task().isQualityReport && !this.task().qualityReport);
  maxProgress = computed(() => (this.needsReport() ? 99 : 100));
  /** النسبة المحفوظة: لا يُنزل عنها */
  minProgress = computed(() => this.task().progress ?? 0);
  /** لا عودة إلى حالة قبل الحالية (منجزة لا تعود قيد التنفيذ، وقيد التنفيذ لا تعود لم تبدأ) */
  statusOptions = computed(() =>
    TASK_STATUSES.filter(
      (s) =>
        s.value >= this.task().status && !(this.needsReport() && s.value === StudyTaskStatus.Done),
    ),
  );

  form = this.fb.nonNullable.group(
    {
      progress: [0, [Validators.required, Validators.min(0), Validators.max(100)]],
      status: [StudyTaskStatus.NotStarted as StudyTaskStatus],
    },
    {
      validators: (group) => {
        const progress = Number(group.get('progress')?.value);
        if (
          this.reportRequired &&
          (progress >= 100 || group.get('status')?.value === StudyTaskStatus.Done)
        )
          return { needsReport: true };
        if (progress < this.floor || Number(group.get('status')?.value) < this.statusFloor)
          return { decrease: true };
        return null;
      },
    },
  );
  /** تُضبط في ngOnInit: المدخل task لا يُقرأ عند إنشاء النموذج */
  private reportRequired = false;
  private floor = 0;
  private statusFloor: number = StudyTaskStatus.NotStarted;

  ngOnInit() {
    this.reportRequired = this.needsReport();
    this.floor = this.minProgress();
    this.statusFloor = this.task().status;
    this.form.setValue({ progress: this.task().progress, status: this.task().status });
  }

  /** الحالة تتبع النسبة — دون أن تعود إلى ما قبل الحالة المحفوظة */
  sync() {
    const p = Number(this.form.controls.progress.value) || 0;
    const byProgress =
      p >= 100
        ? StudyTaskStatus.Done
        : p > 0
          ? StudyTaskStatus.InProgress
          : StudyTaskStatus.NotStarted;
    this.form.controls.status.setValue(Math.max(byProgress, this.statusFloor) as StudyTaskStatus);
  }

  /** السحب دون النسبة المحفوظة يُعاد إليها (الحقل الرقمي يُظهر خطأً بدلاً من ذلك كي لا تنقطع الكتابة) */
  slide() {
    if (Number(this.form.controls.progress.value) < this.floor)
      this.form.controls.progress.setValue(this.floor);
    this.sync();
  }

  save() {
    if (this.form.invalid || this.saving()) return;
    const v = this.form.getRawValue();
    trackRequest(
      this.service.updateProgress(this.task().id, {
        progress: Number(v.progress),
        status: v.status,
      }),
      this.saving,
      this.error,
      (saved) => this.saved.emit(saved),
    );
  }
}
