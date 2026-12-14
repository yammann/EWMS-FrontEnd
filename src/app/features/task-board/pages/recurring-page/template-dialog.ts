import { Component, OnInit, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AssignedTaskService } from '../../data-access/assigned-task.service';
import {
  SaveTemplateRequest,
  TaskPriority,
  TaskTemplate,
  TASK_PRIORITY_LABEL,
  TASK_PRIORITY_VALUE,
} from '../../data-access/assigned-task.models';
import { Modal } from '@shared/ui/modal';
import { Alert } from '@shared/ui/alert';
import { FormActions } from '@shared/ui/form-actions';
import { LineList, cleanLines } from '@shared/ui/line-list';
import { SearchSelect, SelectOption } from '@shared/ui/search-select';

/** نافذة قالب: الاسم والعنوان والوصف والأولوية والمدة وبنود التحقق (بند في كل سطر) */
@Component({
  selector: 'app-template-dialog',
  imports: [SearchSelect, SelectOption, FormActions, Alert, FormsModule, LineList, Modal],
  template: `
    <app-modal [heading]="template() ? 'تعديل القالب' : 'قالب جديد'" size="lg" [busy]="saving()" (closed)="closed.emit()">
      <form (ngSubmit)="save()">
        <div class="modal-body form-stack">
          <app-alert [message]="error()" />
          <label class="form-field"><span class="form-label">اسم القالب <small class="muted">(لك وحدك)</small></span>
            <input autocomplete="off" name="name" maxlength="100" [(ngModel)]="name" placeholder="مثال: جرد المستودع الشهري" autofocus></label>
          <label class="form-field"><span class="form-label">عنوان المهمة</span>
            <input autocomplete="off" name="title" maxlength="200" [(ngModel)]="title"></label>
          <label class="form-field"><span class="form-label">الوصف والتعليمات <small class="muted">(اختياري)</small></span>
            <textarea name="description" rows="4" maxlength="4000" [(ngModel)]="description"></textarea></label>
          <div class="two">
            <label class="form-field"><span class="form-label">الأولوية</span>
              <app-select name="priority" [(ngModel)]="priority">
                @for (p of priorities; track p) { <option [value]="p">{{ priorityLabel[p] }}</option> }
              </app-select></label>
            <label class="form-field"><span class="form-label">مدة التسليم <small class="muted">(أيام من الإنشاء، فارغ = بلا موعد)</small></span>
              <input autocomplete="off" name="days" type="number" min="0" max="365" [(ngModel)]="days"></label>
          </div>
          <div class="form-field"><span class="form-label">بنود التحقق <small class="muted">(+ أو Enter لبند جديد، − للحذف)</small></span>
            <app-line-list [(values)]="items" [max]="30" [disabled]="saving()" label="بند التحقق" placeholder="مثال: جرد الأصناف" /></div>
        </div>
        <app-form-actions [busy]="saving()" [disabled]="!name.trim() || !title.trim()" label="حفظ" busyLabel="جارٍ الحفظ…" (dismissed)="closed.emit()" />
      </form>
    </app-modal>`,
  styles: [
    `.two { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; } @media (max-width: 560px) { .two { grid-template-columns: 1fr; } }`,
  ],
})
export class TemplateDialog implements OnInit {
  private service = inject(AssignedTaskService);
  template = input<TaskTemplate | null>(null);
  saved = output<TaskTemplate>();
  closed = output<void>();

  priorities: TaskPriority[] = ['Low', 'Normal', 'High', 'Urgent'];
  priorityLabel = TASK_PRIORITY_LABEL;
  name = '';
  title = '';
  description = '';
  priority: TaskPriority = 'Normal';
  days: number | null = null;
  items: string[] = [''];
  saving = signal(false);
  error = signal('');

  ngOnInit() {
    const t = this.template();
    if (t) {
      this.name = t.name;
      this.title = t.title;
      this.description = t.description;
      this.priority = t.priority;
      this.days = t.defaultDueDays;
      this.items = t.items.length ? [...t.items] : [''];
    }
  }

  save() {
    if (this.saving()) return;
    const body: SaveTemplateRequest = {
      name: this.name.trim(),
      title: this.title.trim(),
      description: this.description.trim(),
      priority: TASK_PRIORITY_VALUE[this.priority],
      defaultDueDays:
        this.days === null || this.days === ('' as unknown) ? null : Number(this.days),
      items: cleanLines(this.items),
    };
    this.saving.set(true);
    this.error.set('');
    const t = this.template();
    (t ? this.service.updateTemplate(t.id, body) : this.service.createTemplate(body)).subscribe({
      next: (r) => {
        this.saving.set(false);
        this.saved.emit(r);
      },
      error: (e) => {
        this.saving.set(false);
        this.error.set(e.message);
      },
    });
  }
}
