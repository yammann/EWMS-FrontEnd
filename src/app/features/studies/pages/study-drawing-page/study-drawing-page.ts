import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Observable, finalize, firstValueFrom } from 'rxjs';
import { AppPermission } from '@core/constants/access';
import { AuthService } from '@core/services/auth.service';
import { UtcPipe } from '@shared/pipes/format.pipes';
import { Alert } from '@shared/ui/alert';
import { ConfirmService } from '@shared/ui/confirm.service';
import { DeleteActionContent } from '@shared/ui/delete-action-content';
import { EmptyState } from '@shared/ui/empty-state';
import { Icon } from '@shared/ui/icon';
import { ToastService } from '@shared/ui/toast.service';
import { latestRequest, trackRequest } from '@shared/ui/track-request';
import {
  StudyDesignApprovalFormDialog,
  CdaVersion,
} from '../../components/drawings/design-approval-form-dialog';
import { StudyDrawingFormDialog } from '../../components/drawings/drawing-form-dialog';
import { StudyDrawingReviewDialog } from '../../components/drawings/drawing-review-dialog';
import { StudyActivity } from '../../components/common/study-activity';
import { StudyAttachments } from '../../components/common/study-attachments';
import { StudyStatusChip } from '../../components/common/study-status-chip';
import { StudyVersionFormDialog } from '../../components/drawings/version-form-dialog';
import { StudyAccess } from '../../data-access/study-access';
import { StudyAttachmentsService } from '../../data-access/study-attachments.service';
import { StudyDocumentsService } from '../../data-access/study-documents.service';
import { StudyDrawingsService } from '../../data-access/study-drawings.service';
import { StudyProjectsService } from '../../data-access/study-projects.service';
import { liveReload } from '@core/services/live-reload';
import {
  ArchitecturalVersion,
  BasisOption,
  DrawingStatus,
  StudyActivityLog,
  StudyDrawing,
  StudyOwnerType,
  StudyProject,
  StudyProjectStatus,
  StudyQualityPhase,
} from '../../data-access/studies.models';
import { dayText } from '@core/utils/format';

type Dialog = 'edit' | 'version' | 'cda' | 'review' | null;

/**
 * صفحة مخطط: بياناته، ونسخه (للمعماري) مع إصدار CDA لكل نسخة، ومراجعته (لغير المعماري)، ومرفقاته.
 * المعماري: نسخ Draft-N بنسخة واحدة قيد الإعداد في كل وقت، ولكل نسخة اعتماد أولي واحد يعتمدها بثلاثة تواقيع.
 * غير المعماري: يُرسَل للمراجعة (الحالة بانتظار المراجعة) ثم يعتمده من يملك ReviewStudyDrawing أو يرفضه بملاحظة.
 * الأعلام (canEdit، canReview) من الخادم، والتعديل للقسم المُصدِر وحده.
 * مخطط مشروع فرع جغرافي (isRegional، 2026-12-05): رفعه التنسيق والارتباط كما ورد فهو معتمد ونسخه معتمدة عند رفعها،
 * بلا مراجعة ولا CDA؛ يعدّله رافعه أو يحذفه ونسخه ما دام المشروع جارياً، وتظهر «ورد من» فرع الدراسات و«رفعه».
 */
@Component({
  selector: 'app-study-drawing-page',
  imports: [
    DatePipe,
    UtcPipe,
    RouterLink,
    Alert,
    DeleteActionContent,
    EmptyState,
    Icon,
    StudyStatusChip,
    StudyAttachments,
    StudyDrawingFormDialog,
    StudyVersionFormDialog,
    StudyDesignApprovalFormDialog,
    StudyDrawingReviewDialog,
    StudyActivity,
  ],
  templateUrl: './study-drawing-page.html',
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/list-tools.scss',
    './study-drawing-page.scss',
  ],
})
export class StudyDrawingPage {
  private service = inject(StudyDrawingsService);
  private projects = inject(StudyProjectsService);
  private documents = inject(StudyDocumentsService);
  private attachments = inject(StudyAttachmentsService);
  private router = inject(Router);
  private toast = inject(ToastService);
  private confirm = inject(ConfirmService);
  private auth = inject(AuthService);
  private latest = latestRequest();

  access = inject(StudyAccess).can;
  fmt = dayText;
  drawingOwner = 8 as StudyOwnerType;
  versionOwner = 9 as StudyOwnerType;

  id = signal(0);
  drawing = signal<StudyDrawing | null>(null);
  project = signal<StudyProject | null>(null);
  basis = signal<BasisOption[]>([]);
  loading = signal(false);
  error = signal('');
  busy = signal(false);
  /** طلب الحذف وحده (busy يشمل كل العمليات): يحرّك زر الحذف المشترك */
  deleting = signal(false);
  actionError = signal('');
  dialog = signal<Dialog>(null);
  editingVersion = signal<ArchitecturalVersion | null>(null);
  cdaFor = signal<CdaVersion | null>(null);
  /** آخر قرار مراجعة رفض هذا المخطط (من سجل الدراسة): سببه يراه القسم المُصدِر لتعديله */
  rejection = signal<StudyActivityLog | null>(null);
  /** أحداث هذا المخطط ونسخه فقط من سجل الدراسة */
  logFilter = computed(() => {
    const d = this.drawing();
    const versions = new Set((d?.versions ?? []).map((v) => v.id));
    return (e: StudyActivityLog) =>
      (e.entityType === 8 && e.entityId === d?.id) ||
      (e.entityType === 9 && versions.has(e.entityId));
  });
  /** نسخة تُعرض مرفقاتها */
  filesOf = signal<number | null>(null);

  isArchitectural = computed(() => this.drawing()?.kind === 1);
  /** مخطط مركزي غير معماري بانتظار المراجعة: لا يُحذف آخر ملف له (الخادم يرفضه بـ 400) — الاستبدال برفع الجديد ثم حذف القديم */
  keepLastFile = computed(() =>
    !this.regional() &&
    !this.isArchitectural() &&
    this.drawing()?.status === DrawingStatus.PendingReview
      ? 'المخطط بانتظار المراجعة: لا يُحذف آخر ملف له. لاستبداله ارفع الملف البديل أولاً ثم احذف القديم.'
      : null,
  );
  /** مخطط مشروع فرع جغرافي: معتمد كما ورد، بلا مراجعة ولا CDA */
  regional = computed(() => !!this.drawing()?.isRegional);
  /** طُبعت مخططات المشروع وأُرشفت والتسليم قيد التوقيع: الخادم يقفلها (canEdit = false) حتى يُرفض التسليم */
  archivedLock = computed(() => {
    const p = this.project();
    return (
      !!p &&
      p.qualityPhase === StudyQualityPhase.Archived &&
      p.status !== StudyProjectStatus.Completed &&
      p.status !== StudyProjectStatus.Cancelled
    );
  });
  /** تعديل المخطط ومرفقاته: القسم المُصدِر (علم الخادم) بصلاحية التعديل */
  canAttach = computed(
    () => !!this.drawing()?.canEdit && this.auth.hasPermission(AppPermission.EditStudyDrawing),
  );
  canEditVersions = computed(
    () =>
      !!this.drawing()?.canEdit && this.auth.hasPermission(AppPermission.EditArchitecturalVersion),
  );
  /** النسخة قيد الإعداد الحالية (لا تُنشأ نسخة جديدة معها) */
  hasOpenVersion = computed(() =>
    (this.drawing()?.versions ?? []).some((v) => v.status === 1 || v.status === 2),
  );
  /** تعديل النسخة وحذفها: قيد الإعداد في المركزية، وفي الفرع الجغرافي المعتمدة عند رفعها أيضاً (ما لم يصدر لها CDA) */
  versionEditable = (v: ArchitecturalVersion) =>
    this.canEditVersions() && (v.status === 1 || (this.regional() && !v.designApprovalId));

  constructor() {
    // التحديث اللحظي: أي حفظ من أي مستخدم في هذه المجالات يعيد تحميل الصفحة
    liveReload('studies', () => this.load(), {
      keys: () => [
        `ProjectDrawing:${this.id()}`,
        ...(this.drawing() ? [`StudyProject:${this.drawing()!.projectId}`] : []),
      ],
    });
    inject(ActivatedRoute)
      .paramMap.pipe(takeUntilDestroyed())
      .subscribe((p) => {
        this.id.set(Number(p.get('id')));
        this.drawing.set(null);
        this.dialog.set(null);
        this.load();
      });
  }

  load() {
    this.latest(this.service.get(this.id()), this.loading, this.error, (d) => {
      this.drawing.set(d);
      if (this.project()?.id !== d.projectId)
        this.projects.get(d.projectId).subscribe({
          next: (p) => {
            this.project.set(p);
            this.loadRejection();
          },
          error: () => undefined,
        });
      else this.loadRejection();
    });
  }

  /** سبب الرفض من سجل الدراسة (يحتاج صلاحية عرضه؛ بدونها لا يظهر شيء) */
  private loadRejection() {
    const d = this.drawing(),
      requestId = this.project()?.chain?.requestId;
    this.rejection.set(null);
    if (!d || d.status !== 4 || !requestId || !this.access().viewActivityLog) return;
    this.documents.activityLog(requestId).subscribe({
      next: (rows) =>
        this.rejection.set(
          rows.find((r) => r.entityType === 8 && r.entityId === d.id && r.action === 5) ?? null,
        ),
      error: () => undefined,
    });
  }

  /** نسخ المعماري المعتمدة (الأساس) تُجلب عند فتح نافذة التعديل لمخطط غير معماري */
  openEdit() {
    const d = this.drawing()!;
    if (d.kind === 1) {
      this.dialog.set('edit');
      return;
    }
    this.service.approvedBasis(d.projectId).subscribe({
      next: (list) => {
        this.basis.set(list);
        this.dialog.set('edit');
      },
      error: () => {
        this.basis.set([]);
        this.dialog.set('edit');
      },
    });
  }

  set(d: StudyDrawing, message?: string) {
    this.drawing.set(d);
    this.dialog.set(null);
    this.editingVersion.set(null);
    this.cdaFor.set(null);
    if (message) this.toast.success(message);
  }

  async remove() {
    const d = this.drawing()!;
    if (
      !(await this.confirm.ask(
        `حذف المخطط «${d.name}»؟${d.isRegional ? '' : ' يُحذف قبل اعتماده فقط.'}`,
        'حذف',
      ))
    )
      return;
    this.deleting.set(true);
    this.run(this.service.remove(d.id).pipe(finalize(() => this.deleting.set(false))), () => {
      this.toast.success('حُذف المخطط');
      this.router.navigate(['/studies/projects', d.projectId], {
        queryParams: { tab: 'drawings' },
      });
    });
  }

  async removeVersion(v: ArchitecturalVersion) {
    if (!(await this.confirm.ask(`حذف النسخة ${v.label}؟`, 'حذف'))) return;
    this.run(this.service.removeVersion(v.id), (d) => this.set(d, 'حُذفت النسخة'));
  }

  openCda(v: ArchitecturalVersion) {
    this.cdaFor.set({ id: v.id, label: v.label, drawingName: this.drawing()!.name });
    this.dialog.set('cda');
  }

  cdaCreated(id: number) {
    this.dialog.set(null);
    this.cdaFor.set(null);
    this.toast.success('أُصدر اعتماد المخططات الأولي — تواقيعه الثلاثة بانتظار أصحابها');
    this.router.navigate(['/studies/design-approvals', id]);
  }

  /** إرسال مخطط غير معماري للمراجعة: قيد الإعداد أو مرفوض، للقسم المُصدِر (علم الخادم canEdit) */
  canSubmit = computed(() => {
    const d = this.drawing();
    return (
      !!d &&
      d.canEdit &&
      !this.regional() &&
      !this.isArchitectural() &&
      (d.status === 1 || d.status === 4)
    );
  });

  /** مرفقات المخطط نفسه (لا مرفقات النسخ): قائمتها تتحدّث عند كل رفع أو حذف */
  private drawingFiles = viewChild<StudyAttachments>('drawingFiles');
  /** لا يُرسل المخطط للمراجعة بلا ملف واحد على الأقل */
  hasFiles = computed(() => (this.drawingFiles()?.items().length ?? 0) > 0);

  /** يحوّل الحالة إلى «بانتظار المراجعة» بطلب التعديل نفسه وبيانات المخطط الحالية، دون فتح نافذة التعديل */
  async submitForReview() {
    const d = this.drawing()!;
    this.actionError.set('');
    // تحقق أخير من الخادم: قد يكون ملف حُذف من تبويب آخر
    const files = await firstValueFrom(this.attachments.list(this.drawingOwner, d.id)).catch(
      () => null,
    );
    if (files === null) {
      this.actionError.set('تعذر التحقق من مرفقات المخطط — أعد المحاولة');
      return;
    }
    if (!files.length) {
      this.actionError.set('لا يُرسل المخطط للمراجعة دون مرفقات: أرفق ملف المخطط أولاً');
      return;
    }
    if (
      !(await this.confirm.ask(
        `إرسال المخطط «${d.name}» للمراجعة؟ يظهر عندها لمن يملك صلاحية مراجعة المخططات ليعتمده أو يرفضه.`,
        'إرسال للمراجعة',
      ))
    )
      return;
    this.actionError.set('');
    this.run(
      this.service.update(d.id, {
        projectId: d.projectId,
        kind: d.kind,
        name: d.name,
        drawingNumber: d.drawingNumber,
        drawingDate: d.drawingDate.slice(0, 10),
        description: d.description ?? null,
        basedOnVersionId: d.basedOnVersionId ?? null,
        status: 2,
        rowVersion: d.rowVersion,
      }),
      (saved) => this.set(saved, 'أُرسل المخطط للمراجعة'),
    );
  }

  review(approve: boolean, note: string) {
    this.run(this.service.review(this.id(), { approve, note }), (d) =>
      this.set(d, approve ? 'اعتُمد المخطط' : 'رُفض المخطط'),
    );
  }

  private run<T>(call: Observable<T>, done: (value: T) => void) {
    trackRequest(call, this.busy, this.actionError, done);
  }
}
