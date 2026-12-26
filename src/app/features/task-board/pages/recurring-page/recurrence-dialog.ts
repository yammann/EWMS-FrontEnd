import { Component, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AssignedTaskService } from '../../data-access/assigned-task.service';
import { AuthService } from '@core/services/auth.service';
import { AppPermission } from '@core/constants/access';
import {
  FREQUENCY_LABEL,
  SaveRecurrenceRequest,
  TaskRecurrence,
  TaskTargetKind,
  TaskTargetOption,
  TaskTemplate,
  WEEK_DAYS,
} from '../../data-access/assigned-task.models';
import { Modal } from '@shared/ui/modal';
import { Alert } from '@shared/ui/alert';
import { FormActions } from '@shared/ui/form-actions';
import { SearchSelect, SelectOption } from '@shared/ui/search-select';
import { localDateInput } from '@core/utils/format';

import { DateInput } from '@shared/ui/date-input';
import { isBeforeAppMinDate } from '@core/constants/dates';
const TARGET_LABEL: Record<TaskTargetKind, string> = {
  Department: 'قسم',
  Office: 'مكتب',
  User: 'موظف',
};

/** نافذة مهمة دورية: قالب + جهة + جدول */
@Component({
  selector: 'app-recurrence-dialog',
  imports: [DateInput, SearchSelect, SelectOption, FormActions, Alert, FormsModule, Modal],
  templateUrl: './recurrence-dialog.html',
  styles: [
    `
    .two { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
    @media (max-width: 560px) { .two { grid-template-columns: 1fr; } }
    .note { margin: 0; padding: 10px 12px; border-radius: var(--radius-md); background: var(--ink-50); font-size: var(--text-sm); color: var(--ink-600); }
  `,
  ],
})
export class RecurrenceDialog implements OnInit {
  private service = inject(AssignedTaskService);
  private auth = inject(AuthService);

  recurrence = input<TaskRecurrence | null>(null);
  templates = input<TaskTemplate[]>([]);
  saved = output<TaskRecurrence>();
  closed = output<void>();

  freq = FREQUENCY_LABEL;
  weekDays = WEEK_DAYS;
  targetLabel = TARGET_LABEL;
  kinds = computed<TaskTargetKind[]>(() => {
    const k: TaskTargetKind[] = [];
    if (this.auth.hasPermission(AppPermission.AssignTaskToDepartment)) k.push('Department');
    if (this.auth.hasPermission(AppPermission.AssignTaskToOffice)) k.push('Office');
    if (this.auth.hasPermission(AppPermission.AssignTaskToUser)) k.push('User');
    return k;
  });
  kind = signal<TaskTargetKind>('User');
  targets = signal<TaskTargetOption[]>([]);
  loadingTargets = signal(false);

  templateId = 0;
  targetId = 0;
  frequency = 1;
  dayOfWeek = 0;
  dayOfMonth = 1;
  dueAfterDays: number | null = null;
  startDate = localDateInput(new Date());
  endDate = '';
  saving = signal(false);
  error = signal('');

  ngOnInit() {
    const r = this.recurrence();
    this.kind.set(r?.targetType ?? this.kinds()[0] ?? 'User');
    if (r) {
      this.templateId = r.templateId;
      this.frequency = r.frequency;
      this.dayOfWeek = r.dayOfWeek ?? 0;
      this.dayOfMonth = r.dayOfMonth ?? 1;
      this.dueAfterDays = r.dueAfterDays;
      this.startDate = r.startDate.slice(0, 10);
      this.endDate = r.endDate?.slice(0, 10) ?? '';
    }
    this.loadTargets(r?.targetId ?? 0);
  }

  chooseKind(kind: TaskTargetKind) {
    this.kind.set(kind);
    this.loadTargets(0);
  }

  private loadTargets(selected: number) {
    this.targets.set([]);
    this.targetId = 0;
    this.loadingTargets.set(true);
    this.service.targets({ type: this.kind() }).subscribe({
      next: (list) => {
        this.targets.set(list);
        this.targetId = list.some((t) => t.id === selected) ? selected : 0;
        this.loadingTargets.set(false);
      },
      error: (e) => {
        this.error.set(e.message);
        this.loadingTargets.set(false);
      },
    });
  }

  save() {
    // تاريخ أقدم من المسموح مكتوب باليد: الحقل يعرض الرسالة ولا نحفظ
    if (this.saving() || isBeforeAppMinDate(this.startDate) || isBeforeAppMinDate(this.endDate))
      return;
    const body: SaveRecurrenceRequest = {
      templateId: Number(this.templateId),
      targetType: this.kind(),
      targetId: Number(this.targetId),
      frequency: Number(this.frequency),
      dayOfWeek: this.frequency === 2 ? Number(this.dayOfWeek) : null,
      dayOfMonth: this.frequency === 3 ? Number(this.dayOfMonth) : null,
      dueAfterDays:
        this.dueAfterDays === null || this.dueAfterDays === ('' as unknown)
          ? null
          : Number(this.dueAfterDays),
      startDate: this.startDate,
      endDate: this.endDate || null,
    };
    this.saving.set(true);
    this.error.set('');
    const r = this.recurrence();
    (r ? this.service.updateRecurrence(r.id, body) : this.service.createRecurrence(body)).subscribe(
      {
        next: (saved) => {
          this.saving.set(false);
          this.saved.emit(saved);
        },
        error: (e) => {
          this.saving.set(false);
          this.error.set(e.message);
        },
      },
    );
  }
}
