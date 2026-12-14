import { Component, effect, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AssignedTaskService } from '../data-access/assigned-task.service';
import { AuthService } from '@core/services/auth.service';
import { AppPermission } from '@core/constants/access';
import { AssignedTaskCard, TaskLinkType } from '../data-access/assigned-task.models';

/** المهام المرتبطة بسجل (تُعرض في صفحة الطلب/الموقع) — تظهر فقط لمن يحق له عرض السجل ولوحة المهام */
@Component({
  selector: 'app-linked-tasks',
  template: `
    @if (tasks().length) {
      <section class="panel linked">
        <div class="panel-heading"><div><h2>المهام المرتبطة</h2><p class="muted">مهام في لوحة المهام مرتبطة بهذا السجل</p></div></div>
        <ul>
          @for (t of tasks(); track t.id) {
            <li><a href="javascript:void 0" (click)="open(t)">{{ t.title }}</a>
              <span class="chip">{{ t.statusAr }}</span><small>{{ t.targetName }}</small></li>
          }
        </ul>
      </section>
    }`,
  styles: [
    `
    ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; }
    li { display: flex; align-items: center; gap: 10px; padding: 8px 12px; border-radius: var(--radius-md); background: var(--fill); font-size: var(--text-base); }
    li a { flex: 1; font-weight: 700; color: var(--brand-700); }
    .chip { padding: 2px 10px; border-radius: var(--radius-full); background: var(--brand-50); color: var(--brand-700); font-size: var(--text-xs); font-weight: 700; }
    small { color: var(--ink-500); }
  `,
  ],
})
export class LinkedTasks {
  private service = inject(AssignedTaskService);
  private auth = inject(AuthService);
  private router = inject(Router);

  entityType = input.required<TaskLinkType>();
  entityId = input.required<number>();
  tasks = signal<AssignedTaskCard[]>([]);

  constructor() {
    effect((onCleanup) => {
      const [type, id] = [this.entityType(), this.entityId()];
      if (!id || !this.auth.hasPermission(AppPermission.ViewTaskBoard)) {
        this.tasks.set([]);
        return;
      }
      const sub = this.service
        .byLink(type, id)
        .subscribe({ next: (t) => this.tasks.set(t), error: () => this.tasks.set([]) });
      onCleanup(() => sub.unsubscribe());
    });
  }

  open(t: AssignedTaskCard) {
    this.router.navigateByUrl(`/task-board?task=${t.id}`);
  }
}
