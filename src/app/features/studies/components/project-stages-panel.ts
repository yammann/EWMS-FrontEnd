import { Component, computed, inject, input, output, signal } from '@angular/core';
import { Observable } from 'rxjs';
import { ActionIcon, ActionKind } from '@shared/ui/action-icon';
import { Alert } from '@shared/ui/alert';
import { ConfirmService } from '@shared/ui/confirm.service';
import { Icon } from '@shared/ui/icon';
import { ToastService } from '@shared/ui/toast.service';
import { StudyAccess } from '../data-access/study-access';
import { StudyProjectsService } from '../data-access/study-projects.service';
import { ProjectStage, StageTask, StudyProject, StudyQualityPhase, StudyTaskStatus } from '../data-access/studies.models';
import { StudyProgress } from './progress-bar';
import { StudyQualityReportFile } from './quality-report-file';
import { StudyStageFormDialog } from './stage-form-dialog';
import { StudyStatusChip } from './study-status-chip';
import { StudyTaskFormDialog } from './task-form-dialog';
import { StudyTaskProgressDialog } from './task-progress-dialog';
import { ActionButton } from '@shared/ui/action-button';
import { Pager } from '@shared/ui/pager';

const day = (v: string | null | undefined) => v ? v.slice(0, 10).replaceAll('-', '/') : '—';
/** عدد المهام في صفحة المرحلة الواحدة */
const TASKS_PER_PAGE = 10;

/**
 * مراحل المشروع بمهامها: كل مرحلة بطاقة فيها نسبتها ووزنها وتواريخها وقسمها المسؤول ومهامها.
 * المراحل متتابعة: تُغلق بالترتيب بعد إنجاز كل مهامها، ولا يُعاد فتح إلا الأخيرة المغلقة. مراحل المستندات يصنعها النظام
 * مغلقة ولا تُعدَّل ولا تُحذف ولا تدخل في النسبة. أزرار المراحل بأعلام المشروع (canAddStage/canEditStages/canDeleteStages/
 * canCloseStages: الصلاحية + قاعدة المسار — الجغرافي للتنسيق وحده)، والخادم يرفض ما لا يجوز برسالة عربية.
 * عند أي تغيير يُطلق `changed` فتعيد صفحة المشروع تحميل المشروع ومهامه.
 */
@Component({
  selector: 'app-study-project-stages-panel',
  imports: [
    ActionButton, ActionIcon, Alert, Icon, StudyProgress, StudyStatusChip, StudyStageFormDialog, StudyTaskFormDialog, StudyTaskProgressDialog,
    StudyQualityReportFile, Pager
  ],
  template: `
    <section class="panel">
      <div class="panel-heading">
        <div><h2>المراحل والمهام</h2><p>مراحل المستندات يُنشئها النظام مغلقة مع المشروع، ومراحل العمل يضيفها القسم باسمها، ثم يُحال المشروع إلى ضبط الجودة فيضيف مراحله في آخرها. تُغلق المراحل بالترتيب بعد إنجاز كل مهامها، ونسبة المشروع من أوزان مراحل العمل والجودة.</p></div>
        @if (project().canAddStage) {
          <button type="button" class="btn" (click)="stageDialog.set({ stage: null })">{{ qualityStep() ? '+ مرحلة جودة' : '+ مرحلة' }}</button>
        }
      </div>
      <app-alert [message]="error()" />

      @if (!project().stages.length) { <p class="muted">لا مراحل بعد.</p> }
      @else if (!hasWorkStage() && project().status === 1) {
        <p class="muted">لا مراحل عمل بعد{{ project().canAddStage ? ' — أضفها بزر «+ مرحلة»' : '' }}. الإحالة إلى ضبط الجودة تحتاج مرحلة عمل واحدة مغلقة على الأقل.</p>
      }
      @if (qualityStep() && !hasQualityStage()) {
        <p class="muted">لا مراحل جودة بعد{{ project().canAddStage ? ' — أضفها بزر «+ مرحلة جودة»' : '' }}. اعتماد ضبط الجودة يحتاج مرحلة جودة واحدة مغلقة على الأقل.</p>
      }
      <ol class="stages">
        @for (s of project().stages; track s.id; let last = $last) {
          <li class="stage" [class.closed]="s.status === 3" [class.doc]="s.linkedDocument !== 0" [class.quality]="s.isQualityControl">
            <header>
              <span class="order" aria-hidden="true">{{ s.sortOrder }}</span>
              <div class="title">
                <strong>{{ s.name }}@if (s.isQualityControl) { <span class="tag">ضبط الجودة</span> }@if (s.isQualityReport) { <span class="tag required">إلزامية</span> }</strong>
                <small class="muted">
                  @if (s.linkedDocument) { مرحلة مستند ({{ s.linkedDocumentName }}) · لا تدخل في نسبة المشروع }
                  @else { وزن {{ s.weight }}@if (s.responsibleDepartmentName) { · {{ s.responsibleDepartmentName }} } }
                  · {{ fmt(s.plannedStartDate) }} ← {{ fmt(s.plannedEndDate) }}
                </small>
              </div>
              <app-study-status-chip kind="progress" [status]="s.status" [name]="s.statusName" />
              @if (!s.linkedDocument) { <app-study-progress [percent]="s.progress" /> }
            </header>

            <div class="stage-actions">
              @if (project().canCloseStages && s.status !== 3 && !busy()) { <button type="button" class="btn btn-sm" (click)="close(s)">إغلاق المرحلة</button> }
              @if (project().canCloseStages && s.status === 3 && !s.linkedDocument && last) {
                @let reopening = pending().has('reopen-' + s.id);
                <button type="button" class="btn btn-ghost btn-sm" appAction="reactivate" [iconSize]="16" [busy]="reopening" (click)="reopen(s)">إعادة فتح</button>
              }
              @if (s.canAddTask) { <button type="button" class="btn btn-ghost btn-sm" (click)="taskDialog.set({ stage: s, task: null })">+ مهمة</button> }
              @if (project().canEditStages && s.status !== 3 && !s.linkedDocument) { <button type="button" class="btn btn-ghost btn-sm" (click)="stageDialog.set({ stage: s })"><app-action-icon kind="edit" [size]="15" /> تعديل</button> }
              @if (project().canEditStages && !s.linkedDocument && s.status !== 3) {
                <button type="button" class="icon-btn" aria-label="تقديم المرحلة" [disabled]="!canMove(s, -1) || busy()" (click)="move(s, -1)"><app-icon name="turnUp" [size]="15" /></button>
                <button type="button" class="icon-btn down" aria-label="تأخير المرحلة" [disabled]="!canMove(s, 1) || busy()" (click)="move(s, 1)"><app-icon name="turnUp" [size]="15" /></button>
              }
              @if (project().canDeleteStages && !s.linkedDocument && !s.isQualityReport && s.status !== 3) {
                @let removing = pending().has('delete-stage-' + s.id);
                <button type="button" class="icon-btn del" aria-label="حذف المرحلة" appAction="delete" [iconSize]="15" [busy]="removing" (click)="removeStage(s)"></button>
              }
            </div>

            @if (tasksOf(s.id); as list) {
              @if (list.length) {
                <div class="table-wrap"><table>
                  <thead><tr><th>المهمة</th><th>المسندة إلى</th><th>الفترة المخططة</th><th>الوزن</th><th>الإنجاز</th><th>الحالة</th><th></th></tr></thead>
                  <tbody>
                    @for (t of pageOf(s.id); track t.id) {
                      <tr>
                        <td><span class="cell-strong">{{ t.title }}</span>@if (t.description) { <small>{{ t.description }}</small> }
                          @if (t.isQualityReport) {
                            <app-study-quality-report-file class="task-report" [report]="t.qualityReport" [taskId]="t.canUploadReport ? t.id : null"
                              emptyText="لم يُرفع التقرير بعد — تكتمل المهمة برفعه." (uploaded)="done('رُفع تقرير ضبط الجودة', 'save')" />
                          }</td>
                        <td>{{ t.targetTypeName }}: {{ t.targetName }}</td>
                        <td class="mono">{{ fmt(t.plannedStartDate) }} ← {{ fmt(t.plannedEndDate) }}</td>
                        <td class="mono">{{ t.weight }}</td>
                        <td><app-study-progress [percent]="t.progress" /></td>
                        <td><app-study-status-chip kind="progress" [status]="t.status" [name]="t.statusName" /></td>
                        <td class="row-end">
                          <div class="cell-actions">
                            <!-- مهمة التقرير تكتمل برفعه لا بتحديث النسبة -->
                            @if (t.canUpdateProgress && !t.isQualityReport) { <button type="button" class="btn btn-sm" (click)="progressDialog.set(t)">تحديث الإنجاز</button> }
                            @if (t.canEdit && can().editTask) { <button type="button" class="btn btn-ghost btn-sm" (click)="taskDialog.set({ stage: s, task: t })"><app-action-icon kind="edit" [size]="15" /> تعديل</button> }
                            @if (t.canDelete && can().deleteTask) {
                              @let removing = pending().has('delete-task-' + t.id);
                              <button type="button" class="icon-btn del" aria-label="حذف المهمة" appAction="delete" [iconSize]="15" [busy]="removing" (click)="removeTask(t)"></button>
                            }
                          </div>
                        </td>
                      </tr>
                    }
                  </tbody>
                </table></div>
                <app-pager [sizes]="[]" [page]="pageNo(s.id)" [pageSize]="perPage" [total]="list.length" (pageChange)="goPage(s.id, $event)" />
              } @else if (!s.linkedDocument) {
                <p class="muted none">{{ hidden(s) ? s.tasksTotal + ' مهمة في هذه المرحلة، لا تظهر لك تفاصيلها.' : 'لا مهام في هذه المرحلة.' }}</p>
              }
              @if (list.length && hidden(s)) { <p class="muted none">تظهر لك {{ list.length }} من {{ s.tasksTotal }} مهمة في هذه المرحلة.</p> }
            }
          </li>
        }
      </ol>
    </section>

    @if (stageDialog(); as d) {
      @defer (on immediate) { <app-study-stage-form-dialog [project]="project()" [stage]="d.stage" (closed)="stageDialog.set(null)" (saved)="done('حُفظت المرحلة', 'save'); stageDialog.set(null)" /> }
    }
    @if (taskDialog(); as d) {
      @defer (on immediate) { <app-study-task-form-dialog [project]="project()" [stage]="d.stage" [task]="d.task" (closed)="taskDialog.set(null)" (saved)="done('حُفظت المهمة', 'save'); taskDialog.set(null)" /> }
    }
    @if (progressDialog(); as t) {
      @defer (on immediate) { <app-study-task-progress-dialog [task]="t" (closed)="progressDialog.set(null)" (saved)="done('حُدّث الإنجاز', 'save'); progressDialog.set(null)" /> }
    }
  `,
  styles: [`
    .stages { list-style: none; margin: 0; padding: 0; display: grid; gap: 14px; }
    .stage { padding: 14px; border-radius: 14px; background: var(--fill); display: grid; gap: 10px; min-width: 0; }
    .stage.closed { background: var(--brand-50); }
    .stage.doc { padding-block: 10px; }
    .stage.quality { box-shadow: inset 3px 0 0 var(--accent); }
    .tag { margin-inline-start: 8px; padding: 1px 8px; border-radius: 999px; font-size: 11px; font-weight: 600; vertical-align: middle;
      color: var(--warning-700); background: var(--warning-100); }
    .tag.required { color: var(--danger-700); background: var(--danger-100); }
    .task-report { margin-top: 8px; min-width: 260px; }
    .stage.doc header { grid-template-columns: 32px minmax(0, 1fr) auto; }
    header { display: grid; grid-template-columns: 32px minmax(0, 1fr) auto minmax(140px, 220px); align-items: center; gap: 12px; }
    .order { width: 32px; height: 32px; display: grid; place-items: center; border-radius: 50%; background: var(--material, #fff); font-weight: 700; font-size: 13px; }
    .title { display: grid; min-width: 0; }
    .stage-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
    .icon-btn.down app-icon { transform: rotate(180deg); display: inline-grid; }
    .del { color: var(--danger-700); }
    .none { margin: 0; font-size: 13px; }
    td small { display: block; color: var(--ink-500); font-size: 12px; }
    .cell-actions { display: flex; align-items: center; justify-content: flex-end; gap: 8px; white-space: nowrap; }
    @media (max-width: 760px) { header { grid-template-columns: 32px minmax(0, 1fr); } header app-study-progress { grid-column: 1 / -1; } }
  `]
})
export class StudyProjectStagesPanel {
  private service = inject(StudyProjectsService);
  private confirm = inject(ConfirmService);
  private toast = inject(ToastService);

  project = input.required<StudyProject>();
  /** كل مهام المشروع (تُحمَّل مرة في الصفحة وتتشاركها اللوحة والـ Gantt) */
  tasks = input<StageTask[]>([]);
  changed = output<void>();

  can = inject(StudyAccess).can;
  pending = signal<ReadonlySet<string>>(new Set());
  busy = computed(() => this.pending().size > 0);
  error = signal('');
  stageDialog = signal<{ stage: ProjectStage | null } | null>(null);
  taskDialog = signal<{ stage: ProjectStage; task: StageTask | null } | null>(null);
  progressDialog = signal<StageTask | null>(null);

  fmt = day;
  private byStage = computed(() => {
    const map = new Map<number, StageTask[]>();
    for (const t of this.tasks()) (map.get(t.stageId) ?? map.set(t.stageId, []).get(t.stageId)!).push(t);
    return map;
  });
  tasksOf(stageId: number) { return this.byStage().get(stageId) ?? []; }

  // ─────────── صفحات مهام كل مرحلة ───────────
  // المهام المفتوحة أولاً والمنجزة (القديمة) بعدها، ثم تُقسَّم صفحات من 10 لكل مرحلة على حدة
  perPage = TASKS_PER_PAGE;
  private pages = signal<Record<number, number>>({});
  private ordered = computed(() => {
    const map = new Map<number, StageTask[]>();
    for (const [id, list] of this.byStage())
      map.set(id, [...list].sort((a, b) => Number(a.status === StudyTaskStatus.Done) - Number(b.status === StudyTaskStatus.Done)));
    return map;
  });
  /** صفحة المرحلة بعد قصّها إلى المتاح (إن نقصت المهام بحذف) */
  pageNo(stageId: number) {
    const pages = Math.max(1, Math.ceil(this.tasksOf(stageId).length / TASKS_PER_PAGE));
    return Math.min(this.pages()[stageId] ?? 1, pages);
  }
  pageOf(stageId: number) {
    const from = (this.pageNo(stageId) - 1) * TASKS_PER_PAGE;
    return (this.ordered().get(stageId) ?? []).slice(from, from + TASKS_PER_PAGE);
  }
  goPage(stageId: number, page: number) { this.pages.update(p => ({ ...p, [stageId]: page })); }
  hasWorkStage = computed(() => this.project().stages.some(s => !s.linkedDocument && !s.isQualityControl));
  hasQualityStage = computed(() => this.project().stages.some(s => s.isQualityControl));
  /** المشروع عند ضبط الجودة: «إضافة مرحلة» تضيف مرحلة جودة */
  qualityStep = computed(() => this.project().qualityPhase === StudyQualityPhase.QualityControl);
  /** مهام في المرحلة لا تظهر لي (عددها الكلي أكبر مما يصلني) — لا يكون إلا لمن لا يرى المشروع كاملاً */
  hidden(s: ProjectStage) { return !this.project().canViewFull && s.tasksTotal > this.tasksOf(s.id).length; }

  done(message: string, action?: ActionKind) { this.toast.success(message, action); this.changed.emit(); }

  private run<T>(key: string, call: Observable<T>, message: string, action?: ActionKind) {
    if (this.pending().has(key)) return;
    this.pending.update(keys => new Set(keys).add(key));
    this.error.set('');
    call.subscribe({
      next: () => this.done(message, action),
      error: e => { this.error.set(e.message ?? 'تعذّر تنفيذ الإجراء'); this.changed.emit(); }
    }).add(() => this.pending.update(keys => {
      const remaining = new Set(keys);
      remaining.delete(key);
      return remaining;
    }));
  }

  async close(s: ProjectStage) {
    if (!await this.confirm.ask(`إغلاق المرحلة «${s.name}»؟ يجب إنجاز كل مهامها وإغلاق ما قبلها.`, 'إغلاق')) return;
    this.run('close-' + s.id, this.service.closeStage(s.id), 'أُغلقت المرحلة');
  }
  async reopen(s: ProjectStage) {
    if (!await this.confirm.ask(`إعادة فتح المرحلة «${s.name}»؟`, 'إعادة فتح', undefined, 'reactivate')) return;
    this.run('reopen-' + s.id, this.service.reopenStage(s.id), 'أُعيد فتح المرحلة', 'reactivate');
  }
  async removeStage(s: ProjectStage) {
    if (!await this.confirm.ask(`حذف المرحلة «${s.name}»؟ لا يمكن التراجع.`, 'حذف', undefined, 'delete')) return;
    this.run('delete-stage-' + s.id, this.service.removeStage(s.id), 'حُذفت المرحلة', 'delete');
  }
  async removeTask(t: StageTask) {
    if (!await this.confirm.ask(`حذف المهمة «${t.title}»؟ لا يمكن التراجع.`, 'حذف', undefined, 'delete')) return;
    this.run('delete-task-' + t.id, this.service.removeTask(t.id), 'حُذفت المهمة', 'delete');
  }
  /**
   * تُبادل المرحلة جارتها فقط إن كانت الجارة من نوعها (عمل مع عمل، جودة مع جودة) وغير مغلقة:
   * مراحل المستندات والمغلقة ثابتة، ومراحل الجودة تبقى آخر المراحل، ويرتّب كلٌّ مراحل خطوته.
   */
  canMove(s: ProjectStage, step: -1 | 1) {
    const stages = this.project().stages;
    const other = stages[stages.findIndex(x => x.id === s.id) + step];
    return !!other && !other.linkedDocument && other.isQualityControl === s.isQualityControl && other.status !== 3;
  }

  /** تقديم/تأخير مرحلة: المراحل المغلقة ومراحل المستندات تبقى في مكانها ويُرسل الترتيب الجديد كاملاً */
  move(s: ProjectStage, step: -1 | 1) {
    const ids = this.project().stages.map(x => x.id);
    const i = ids.indexOf(s.id), j = i + step;
    if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    this.run('reorder', this.service.reorderStages(this.project().id, ids), 'تغيّر ترتيب المراحل');
  }
}
