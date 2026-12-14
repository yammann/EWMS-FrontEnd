import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { finalize } from 'rxjs';
import { AssignedTaskService } from '../../data-access/assigned-task.service';
import { TaskRecurrence, TaskTemplate } from '../../data-access/assigned-task.models';
import { ConfirmService } from '@shared/ui/confirm.service';
import { DeleteActionContent } from '@shared/ui/delete-action-content';
import { ToastService } from '@shared/ui/toast.service';
import { Alert } from '@shared/ui/alert';
import { PageHeader } from '@shared/ui/page-header';
import { liveReload } from '@core/services/live-reload';
import { RecurrenceDialog } from './recurrence-dialog';
import { TemplateDialog } from './template-dialog';

/** القوالب والمهام الدورية لمن يملك صلاحية إسناد: قوالب خاصة به، وجدولة إنشاء مهام تلقائياً */
@Component({
  selector: 'app-recurring-tasks-page',
  imports: [PageHeader, Alert, DatePipe, DeleteActionContent, TemplateDialog, RecurrenceDialog],
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/data-tools.scss',
  ],
  templateUrl: './recurring-page.html',
  styles: [
    `
    .row { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
    .cards { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(320px, 1fr)); gap: 14px; }
    .card { display: grid; gap: 6px; padding: 16px; border: 1px solid var(--border); border-radius: var(--radius-lg); background: var(--surface); }
    .card.off { opacity: .8; background: var(--ink-50); }
    .head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
    .line { margin: 0; font-size: var(--text-base); color: var(--ink-700); }
    .chip { padding: 2px 10px; border-radius: var(--radius-full); font-size: var(--text-xs); font-weight: 700; background: var(--ink-100); color: var(--ink-600); }
    .chip.on { background: var(--brand-50); color: var(--brand-700); }
    .actions { display: flex; flex-wrap: wrap; gap: 6px; padding-top: 6px; }
    .err { margin: 4px 0 0; font-size: var(--text-sm); }
  `,
  ],
})
export class RecurringTasksPage {
  private service = inject(AssignedTaskService);
  private toast = inject(ToastService);
  private confirm = inject(ConfirmService);
  private router = inject(Router);

  templates = signal<TaskTemplate[]>([]);
  recurrences = signal<TaskRecurrence[]>([]);
  error = signal('');
  templateOpen = signal(false);
  editTemplate = signal<TaskTemplate | null>(null);
  recurrenceOpen = signal(false);
  editRecurrence = signal<TaskRecurrence | null>(null);
  /** البطاقة قيد الحذف ('r'+id للدورية، 't'+id للقالب): تحرّك زر الحذف المشترك وتمنع حذفاً ثانياً معه */
  deletingKey = signal<string | null>(null);

  constructor() {
    // التحديث اللحظي: أي حفظ من أي مستخدم في هذه المجالات يعيد تحميل الصفحة
    liveReload('tasks', () => this.load());
    this.load();
  }

  load() {
    this.service
      .templates()
      .subscribe({ next: (t) => this.templates.set(t), error: (e) => this.error.set(e.message) });
    this.service
      .recurrences()
      .subscribe({ next: (r) => this.recurrences.set(r), error: (e) => this.error.set(e.message) });
  }

  templateSaved() {
    this.templateOpen.set(false);
    this.toast.success('تم حفظ القالب');
    this.load();
  }
  recurrenceSaved() {
    this.recurrenceOpen.set(false);
    this.toast.success('تم حفظ المهمة الدورية');
    this.load();
  }
  openTask(id: number) {
    this.router.navigateByUrl(`/task-board?task=${id}`);
  }

  toggle(r: TaskRecurrence) {
    this.service.setRecurrenceActive(r.id, !r.isActive).subscribe({
      next: () => {
        this.toast.success(r.isActive ? 'أُوقفت المهمة الدورية' : 'استُؤنفت المهمة الدورية');
        this.load();
      },
      error: (e) => this.toast.error(e.message),
    });
  }

  async runNow(r: TaskRecurrence) {
    if (
      !(await this.confirm.ask(
        `إنشاء مهمة الآن من «${r.templateName}» وإسنادها إلى ${r.targetName}؟ لا يتغير موعدها القادم.`,
        'إنشاء',
      ))
    )
      return;
    this.service.runRecurrenceNow(r.id).subscribe({
      next: (t) => {
        this.toast.success(`أُنشئت «${t.title}»`);
        this.load();
      },
      error: (e) => this.toast.error(e.message),
    });
  }

  async removeRecurrence(r: TaskRecurrence) {
    if (
      this.deletingKey() ||
      !(await this.confirm.ask(
        `حذف المهمة الدورية «${r.templateName}»؟ لا تُحذف المهام التي أنشأتها.`,
        'حذف',
      ))
    )
      return;
    this.deletingKey.set('r' + r.id);
    this.service
      .deleteRecurrence(r.id)
      .pipe(finalize(() => this.deletingKey.set(null)))
      .subscribe({
        next: () => {
          this.toast.success('تم الحذف');
          this.load();
        },
        error: (e) => this.toast.error(e.message),
      });
  }

  async removeTemplate(t: TaskTemplate) {
    if (this.deletingKey() || !(await this.confirm.ask(`حذف القالب «${t.name}»؟`, 'حذف'))) return;
    this.deletingKey.set('t' + t.id);
    this.service
      .deleteTemplate(t.id)
      .pipe(finalize(() => this.deletingKey.set(null)))
      .subscribe({
        next: () => {
          this.toast.success('تم الحذف');
          this.load();
        },
        error: (e) => this.toast.error(e.message),
      });
  }
}
