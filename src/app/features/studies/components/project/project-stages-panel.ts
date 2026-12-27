import { Component, computed, inject, input, output, signal } from '@angular/core';
import { Observable } from 'rxjs';
import { ActionIcon, ActionKind } from '@shared/ui/action-icon';
import { Alert } from '@shared/ui/alert';
import { ConfirmService } from '@shared/ui/confirm.service';
import { Icon } from '@shared/ui/icon';
import { ToastService } from '@shared/ui/toast.service';
import { trackRequest } from '@shared/ui/track-request';
import { StudyAccess } from '../../data-access/study-access';
import { StudyProjectsService } from '../../data-access/study-projects.service';
import {
  ProjectStage,
  StageTask,
  StudyProject,
  StudyQualityPhase,
  StudyStageStatus,
  StudyTaskStatus,
} from '../../data-access/studies.models';
import { inVersion } from '../../utils/project-steps';
import { DateReason, StudyDateReasonDialog } from '../common/date-reason-dialog';
import { StudyProgress } from './progress-bar';
import { StudyQualityReportFile } from './quality-report-file';
import { StudyStageFormDialog } from './stage-form-dialog';
import { StudyStatusChip } from '../common/study-status-chip';
import { StudyTaskFormDialog } from './task-form-dialog';
import { StudyTaskProgressDialog } from './task-progress-dialog';
import { ActionButton } from '@shared/ui/action-button';
import { Pager } from '@shared/ui/pager';
import { dayText } from '@core/utils/format';

/** مرحلة أو مهمة يُعدَّل تاريخ نهايتها بسبب */
interface EndDateTarget {
  kind: 'stage' | 'task';
  id: number;
  name: string;
  start: string | null;
  end: string | null;
  rowVersion: string;
}

/** عدد المهام في صفحة المرحلة الواحدة */
const TASKS_PER_PAGE = 10;

/**
 * مراحل المشروع بمهامها: كل مرحلة بطاقة فيها نسبتها ووزنها وتواريخها وقسمها المسؤول ومهامها.
 * المراحل متتابعة: تُغلق بالترتيب بعد إنجاز كل مهامها، ولا يُعاد فتح إلا الأخيرة المغلقة من مراحل الخطوة. مراحل المستندات يصنعها النظام
 * مغلقة ولا تُعدَّل ولا تُحذف ولا تدخل في النسبة. أزرار المراحل بأعلام المشروع (canAddStage/canEditStages/canDeleteStages/
 * canCloseStages: الصلاحية + قاعدة المسار — الجغرافي للتنسيق وحده)، والخادم يرفض ما لا يجوز برسالة عربية.
 * عند أي تغيير يُطلق `changed` فتعيد صفحة المشروع تحميل المشروع ومهامه.
 */
@Component({
  selector: 'app-study-project-stages-panel',
  imports: [
    ActionButton,
    ActionIcon,
    Alert,
    Icon,
    StudyProgress,
    StudyStatusChip,
    StudyStageFormDialog,
    StudyTaskFormDialog,
    StudyTaskProgressDialog,
    StudyDateReasonDialog,
    StudyQualityReportFile,
    Pager,
  ],
  templateUrl: './project-stages-panel.html',
  styles: [
    `
    .stages { list-style: none; margin: 0; padding: 0; display: grid; gap: 14px; }
    .stage { padding: 14px; border-radius: var(--radius-lg); background: var(--fill); display: grid; gap: 10px; min-width: 0; }
    .stage.closed { background: var(--brand-50); }
    .stage.doc { padding-block: 10px; }
    .stage.quality { box-shadow: inset 3px 0 0 var(--accent); }
    .tag { margin-inline-start: 8px; padding: 1px 8px; border-radius: var(--radius-full); font-size: var(--text-xs); font-weight: 700; vertical-align: middle;
      color: var(--warning-700); background: var(--warning-100); }
    .tag.required { color: var(--danger-700); background: var(--danger-100); }
    .tag.version { color: var(--ink-600); background: var(--fill-strong); }
    .task-report { margin-top: 8px; min-width: 260px; }
    .stage.doc header { grid-template-columns: 32px minmax(0, 1fr) auto; }
    header { display: grid; grid-template-columns: 32px minmax(0, 1fr) auto minmax(140px, 220px); align-items: center; gap: 12px; }
    .order { width: 32px; height: 32px; display: grid; place-items: center; border-radius: 50%; background: var(--material, #fff); font-weight: 700; font-size: var(--text-base); }
    .title { display: grid; min-width: 0; }
    .stage-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
    .icon-btn.down app-icon { transform: rotate(180deg); display: inline-grid; }
    .del { color: var(--danger-700); }
    .none { margin: 0; font-size: var(--text-base); }
    td small { display: block; color: var(--ink-500); font-size: var(--text-sm); }
    .cell-actions { display: flex; align-items: center; justify-content: flex-end; gap: 8px; white-space: nowrap; }
    @media (max-width: 760px) { header { grid-template-columns: 32px minmax(0, 1fr); } header app-study-progress { grid-column: 1 / -1; } }
  `,
  ],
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

  // ─────────── تعديل تاريخ نهاية مرحلة أو مهمة بسبب (2026-12-20) ───────────
  endDateDialog = signal<EndDateTarget | null>(null);
  endDateBusy = signal(false);
  endDateError = signal('');
  openEndDate(kind: EndDateTarget['kind'], x: ProjectStage | StageTask) {
    this.endDateError.set('');
    this.endDateDialog.set({
      kind,
      id: x.id,
      name: 'title' in x ? x.title : x.name,
      start: x.plannedStartDate,
      end: x.plannedEndDate,
      rowVersion: x.rowVersion,
    });
  }
  saveEndDate(v: DateReason) {
    const d = this.endDateDialog();
    if (!d || this.endDateBusy()) return;
    const body = { endDate: v.date, reason: v.reason, rowVersion: d.rowVersion };
    const call: Observable<unknown> =
      d.kind === 'stage'
        ? this.service.changeStageEndDate(d.id, body)
        : this.service.changeTaskEndDate(d.id, body);
    trackRequest(call, this.endDateBusy, this.endDateError, () => {
      this.endDateDialog.set(null);
      this.done('عُدِّل تاريخ النهاية', 'save');
    });
  }

  fmt = dayText;
  private byStage = computed(() => {
    const map = new Map<number, StageTask[]>();
    for (const t of this.tasks())
      (map.get(t.stageId) ?? map.set(t.stageId, []).get(t.stageId)!).push(t);
    return map;
  });
  tasksOf(stageId: number) {
    return this.byStage().get(stageId) ?? [];
  }

  // ─────────── صفحات مهام كل مرحلة ───────────
  // المهام المفتوحة أولاً والمنجزة (القديمة) بعدها، ثم تُقسَّم صفحات من 10 لكل مرحلة على حدة
  perPage = TASKS_PER_PAGE;
  private pages = signal<Record<number, number>>({});
  private ordered = computed(() => {
    const map = new Map<number, StageTask[]>();
    for (const [id, list] of this.byStage())
      map.set(
        id,
        [...list].sort(
          (a, b) =>
            Number(a.status === StudyTaskStatus.Done) - Number(b.status === StudyTaskStatus.Done),
        ),
      );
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
  goPage(stageId: number, page: number) {
    this.pages.update((p) => ({ ...p, [stageId]: page }));
  }
  hasWorkStage = computed(() =>
    this.project().stages.some((s) => !s.linkedDocument && !s.isQualityControl),
  );
  hasQualityStage = computed(() => this.project().stages.some((s) => s.isQualityControl));
  /** المشروع عند ضبط الجودة: «إضافة مرحلة» تضيف مرحلة جودة */
  qualityStep = computed(() => this.project().qualityPhase === StudyQualityPhase.QualityControl);
  /**
   * إعادة فتح مرحلة: آخر مرحلة مغلقة من مراحل الخطوة الحالية (العمل، أو الجودة عند ضبط الجودة) كما يشترط الخادم؛ فمراحل الجودة
   * الباقية بعد إعادة المشروع إلى الأقسام أو إعادة فتحه كإصدار جديد لا تحجب آخر مرحلة عمل.
   */
  private reopenableId = computed(() => {
    const p = this.project();
    if (!p.canCloseStages) return null;
    return p.stages
      .filter(
        (s) =>
          !s.linkedDocument &&
          s.isQualityControl === this.qualityStep() &&
          s.status === StudyStageStatus.Closed,
      )
      .reduce<ProjectStage | null>((a, b) => (a && a.sortOrder > b.sortOrder ? a : b), null)?.id;
  });
  canReopen(s: ProjectStage) {
    return s.id === this.reopenableId();
  }
  /** شارة إصدار سابق («V1») على مرحلة لا تُحسب في الإصدار الحالي؛ مراحله بلا شارة */
  previousVersion(s: ProjectStage) {
    return s.linkedDocument || inVersion(s, this.project().version)
      ? null
      : `V${s.projectVersion ?? 1}`;
  }
  /**
   * التعديل للمرحلة المفتوحة، ولمرحلة إصدار سابق يمكن إعادة فتحها: يدخل وزنها في سقف الإصدار الحالي، فقد يلزم تخفيضه أولاً
   */
  canEditStage(s: ProjectStage) {
    if (!this.project().canEditStages || s.linkedDocument) return false;
    return s.status !== StudyStageStatus.Closed || (this.canReopen(s) && !!this.previousVersion(s));
  }
  /** مهام في المرحلة لا تظهر لي (عددها الكلي أكبر مما يصلني) — لا يكون إلا لمن لا يرى المشروع كاملاً */
  hidden(s: ProjectStage) {
    return !this.project().canViewFull && s.tasksTotal > this.tasksOf(s.id).length;
  }

  done(message: string, action?: ActionKind) {
    this.toast.success(message, action);
    this.changed.emit();
  }

  private run<T>(key: string, call: Observable<T>, message: string, action?: ActionKind) {
    if (this.pending().has(key)) return;
    this.pending.update((keys) => new Set(keys).add(key));
    this.error.set('');
    call
      .subscribe({
        next: () => this.done(message, action),
        error: (e) => {
          this.error.set(e.message ?? 'تعذّر تنفيذ الإجراء');
          this.changed.emit();
        },
      })
      .add(() =>
        this.pending.update((keys) => {
          const remaining = new Set(keys);
          remaining.delete(key);
          return remaining;
        }),
      );
  }

  async close(s: ProjectStage) {
    if (
      !(await this.confirm.ask(
        `إغلاق المرحلة «${s.name}»؟ يجب إنجاز كل مهامها وإغلاق ما قبلها.`,
        'إغلاق',
      ))
    )
      return;
    this.run('close-' + s.id, this.service.closeStage(s.id), 'أُغلقت المرحلة');
  }
  async reopen(s: ProjectStage) {
    if (
      !(await this.confirm.ask(
        `إعادة فتح المرحلة «${s.name}»؟`,
        'إعادة فتح',
        undefined,
        'reactivate',
      ))
    )
      return;
    this.run('reopen-' + s.id, this.service.reopenStage(s.id), 'أُعيد فتح المرحلة', 'reactivate');
  }
  async removeStage(s: ProjectStage) {
    if (
      !(await this.confirm.ask(
        `حذف المرحلة «${s.name}»؟ لا يمكن التراجع.`,
        'حذف',
        undefined,
        'delete',
      ))
    )
      return;
    this.run('delete-stage-' + s.id, this.service.removeStage(s.id), 'حُذفت المرحلة', 'delete');
  }
  async removeTask(t: StageTask) {
    if (
      !(await this.confirm.ask(
        `حذف المهمة «${t.title}»؟ لا يمكن التراجع.`,
        'حذف',
        undefined,
        'delete',
      ))
    )
      return;
    this.run('delete-task-' + t.id, this.service.removeTask(t.id), 'حُذفت المهمة', 'delete');
  }
  /**
   * تُبادل المرحلة جارتها فقط إن كانت الجارة من نوعها (عمل مع عمل، جودة مع جودة) وغير مغلقة:
   * مراحل المستندات والمغلقة ثابتة، ومراحل الجودة تبقى آخر المراحل، ويرتّب كلٌّ مراحل خطوته.
   */
  canMove(s: ProjectStage, step: -1 | 1) {
    const stages = this.project().stages;
    const other = stages[stages.findIndex((x) => x.id === s.id) + step];
    return (
      !!other &&
      !other.linkedDocument &&
      other.isQualityControl === s.isQualityControl &&
      other.status !== 3
    );
  }

  /** تقديم/تأخير مرحلة: المراحل المغلقة ومراحل المستندات تبقى في مكانها ويُرسل الترتيب الجديد كاملاً */
  move(s: ProjectStage, step: -1 | 1) {
    const ids = this.project().stages.map((x) => x.id);
    const i = ids.indexOf(s.id),
      j = i + step;
    if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    this.run('reorder', this.service.reorderStages(this.project().id, ids), 'تغيّر ترتيب المراحل');
  }
}
