import { DatePipe } from '@angular/common';
import { ManagerNamePipe } from '../../components/common/external-manager.pipe';
import { Component, computed, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { forkJoin, Observable } from 'rxjs';
import { AppPermission } from '@core/constants/access';
import { AuthService } from '@core/services/auth.service';
import { UtcPipe } from '@shared/pipes/format.pipes';
import { ActionIcon, ActionKind } from '@shared/ui/action-icon';
import { Alert } from '@shared/ui/alert';
import { ConfirmService } from '@shared/ui/confirm.service';
import { DeleteActionContent } from '@shared/ui/delete-action-content';
import { StudyPageSkeleton } from '../../components/common/study-page-skeleton';
import { Icon } from '@shared/ui/icon';
import { ToastService } from '@shared/ui/toast.service';
import { latestRequest, trackRequest } from '@shared/ui/track-request';
import { StudyApprovalsPanel } from '../../components/common/approvals-panel';
import { StudyProgress } from '../../components/project/progress-bar';
import { StudyProjectFormDialog } from '../../components/project/project-form-dialog';
import { StudyProjectDrawingsPanel } from '../../components/drawings/project-drawings-panel';
import { StudyProjectStagesPanel } from '../../components/project/project-stages-panel';
import { StudyProjectTeamPanel } from '../../components/project/project-team-panel';
import { StudyProjectSchedulePanel } from '../../components/schedule/project-schedule-panel';
import { StudyQualityReportFile } from '../../components/project/quality-report-file';
import { StudyReasonDialog } from '../../components/common/reason-dialog';
import { DateReason, StudyDateReasonDialog } from '../../components/common/date-reason-dialog';
import { StudyVersionBadge } from '../../components/common/version-badge';
import { StudyEndDateHistory } from '../../components/project/end-date-history';
import { StudyVersionHistory } from '../../components/project/version-history';
import { StudyActivity } from '../../components/common/study-activity';
import { StudyAttachments } from '../../components/common/study-attachments';
import { StudyChainView } from '../../components/chain/study-chain';
import { StudyGantt } from '../../components/schedule/study-gantt';
import { StudyStatusChip } from '../../components/common/study-status-chip';
import { StudyAccess } from '../../data-access/study-access';
import { responseNumberSignal } from '../../data-access/study-documents.service';
import { StudyChainMemory } from '../../data-access/study-chain-memory';
import { StudyProjectsService } from '../../data-access/study-projects.service';
import {
  StageTask,
  StudyOwnerType,
  StudyProject,
  StudyQualityPhase,
  StudyStageStatus,
  StudyTrack,
} from '../../data-access/studies.models';
import {
  HANDOVER_CONFIRMERS,
  handoverRejection,
  isReopened,
  phaseLabel,
  qualityAwaitingBranchHead,
  qualityBranchHeadReturn,
  qualityReturnPending,
  scheduleRejection,
  scheduleSigners,
  versionBadge,
} from '../../utils/project-steps';
import { ActionButton } from '@shared/ui/action-button';
import { liveReload } from '@core/services/live-reload';
import { dayText, localDateInput } from '@core/utils/format';

type Tab = 'stages' | 'gantt' | 'schedule' | 'team' | 'drawings' | 'more';
type Dialog =
  | 'edit'
  | 'cancel'
  | 'qualityReturn'
  | 'qualityBranchHeadReturn'
  | 'scheduleReturn'
  | 'endDate'
  | 'reopen'
  | null;
const TABS: { key: Tab; label: string }[] = [
  { key: 'stages', label: 'المراحل والمهام' },
  { key: 'gantt', label: 'المخطط الزمني' },
  { key: 'schedule', label: 'الجدول الزمني لتنفيذ المشروع' },
  { key: 'team', label: 'الفريق' },
  { key: 'drawings', label: 'المخططات' },
  { key: 'more', label: 'التواقيع والمرفقات والسجل' },
];

/**
 * صفحة مشروع دراسة: ترويسة بنسبة الإنجاز وإجراءات المشروع، ثم تبويبات:
 * المراحل والمهام، المخطط الزمني (Gantt)، الجدول الزمني لتنفيذ المشروع (ملفا PDF وXML من Primavera P6 أو MS Project، بعد اعتماد الجودة)، الفريق،
 * والتواقيع (تسليم المشروع) والمرفقات والسجل. المشروع ومهامه يُحمَّلان معاً
 * ويُعاد تحميلهما بعد أي تغيير في المراحل والمهام؛ وعمليات الفريق تعيد المشروع كاملاً. الأعلام من الخادم.
 * بعد الجدول الزمني لتنفيذ المشروع: الطباعة والأرشفة ثم تسليم المشروع في صفحتيهما (لا طلب إنجاز منفصل منذ 2026-12-05)، وتشير إليهما ملاحظة الخطوة.
 * المشروع المسلَّم يُعاد فتحه كإصدار جديد (V2…، 2026-12-20): جولة عمل ثم ضبط جودة تكتمل بتوقيع رئيس الفرع، بلا جدول ولا طباعة ولا تسليم.
 * وتاريخ النهاية يُعدَّل بسبب، ويُعرض سجلّ تعديلاته وسجلّ الإصدارات في التبويب الأخير.
 */
@Component({
  selector: 'app-study-project-page',
  imports: [
    ActionButton,
    DatePipe,
    UtcPipe,
    ManagerNamePipe,
    RouterLink,
    ActionIcon,
    Alert,
    DeleteActionContent,
    StudyPageSkeleton,
    Icon,
    StudyChainView,
    StudyStatusChip,
    StudyProgress,
    StudyApprovalsPanel,
    StudyProjectFormDialog,
    StudyProjectStagesPanel,
    StudyProjectTeamPanel,
    StudyProjectDrawingsPanel,
    StudyProjectSchedulePanel,
    StudyGantt,
    StudyReasonDialog,
    StudyDateReasonDialog,
    StudyVersionBadge,
    StudyVersionHistory,
    StudyEndDateHistory,
    StudyAttachments,
    StudyActivity,
    StudyQualityReportFile,
  ],
  templateUrl: './study-project-page.html',
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/list-tools.scss',
    './study-project-page.scss',
  ],
})
export class StudyProjectPage {
  private service = inject(StudyProjectsService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private toast = inject(ToastService);
  private confirm = inject(ConfirmService);
  private auth = inject(AuthService);
  private latest = latestRequest();
  private chainMemory = inject(StudyChainMemory);

  tabs = TABS;
  fmt = dayText;
  ownerType = 5 as StudyOwnerType;
  readonly phases = StudyQualityPhase;
  access = inject(StudyAccess).can;

  id = signal(0);
  project = signal<StudyProject | null>(null);
  /** السلسلة: من المستند متى حُمِّل، وقبله آخر سلسلة عُرضت إن كانت هذه الصفحة منها (فلا تختفي أثناء الانتقال بين خطواتها) */
  chain = computed(() => {
    const p = this.project();
    return p ? (p.chain ?? null) : this.chainMemory.chainFor('project', this.id());
  });
  tasks = signal<StageTask[]>([]);
  /** العدد الكلي للمهام إن قطع الخادم الرد عند حدّه (2000)، وإلا null */
  tasksTruncated = signal<number | null>(null);
  loading = signal(false);
  error = signal('');
  pending = {
    reactivate: signal(false),
    delete: signal(false),
    cancel: signal(false),
    refer: signal(false),
    approve: signal(false),
    qualityReturn: signal(false),
    schedule: signal(false),
    scheduleApprove: signal(false),
    scheduleReturn: signal(false),
    branchHeadApprove: signal(false),
    branchHeadReturn: signal(false),
    endDate: signal(false),
    reopen: signal(false),
  };
  busy = computed(() => Object.values(this.pending).some((p) => p()));
  /** لوحة الجدول الزمني لتنفيذ المشروع (إن كان تبويبها مفتوحاً): لا يُؤكَّد المخطط أثناء رفع ملف */
  private schedulePanel = viewChild(StudyProjectSchedulePanel);
  scheduleUploading = computed(() => this.schedulePanel()?.uploading() ?? false);
  actionError = signal('');
  dialog = signal<Dialog>(null);
  tab = signal<Tab>('stages');
  logVersion = signal(0);

  /** مسار التنسيق (فرع جغرافي): بلا أمر بدء، ومخططاته يرفعها التنسيق والارتباط كما وردت */
  regional = computed(() => this.project()?.track === StudyTrack.Coordination);
  /** المخططات: لمن يملك عرضها، في المسارين (الفرع الجغرافي منذ 2026-12-05) */
  private showDrawings = computed(() => this.access().viewDrawings);
  /** الجدول الزمني لتنفيذ المشروع: لمن يراه (الرؤية الكاملة) أو يرفعه — الخادم يحسبهما */
  showSchedule = computed(() => {
    const p = this.project();
    return !!p && (p.canViewSchedule || p.canUploadSchedule);
  });
  visibleTabs = computed(() =>
    TABS.filter(
      (t) =>
        (t.key !== 'drawings' || this.showDrawings()) &&
        (t.key !== 'schedule' || this.showSchedule()),
    ),
  );
  /** خطوة الصفحة في السلسلة: تبويب الجدول الزمني لتنفيذ المشروع خطوته، وما سواه المشروع */
  chainPage = computed(() =>
    this.activeTab() === 'schedule' && !this.reopened()
      ? ('schedule' as const)
      : ('project' as const),
  );
  activeTab = computed<Tab>(() => {
    const t = this.tab();
    return (t === 'drawings' && !this.showDrawings()) ||
      (t === 'schedule' && this.project() && !this.showSchedule())
      ? 'stages'
      : t;
  });

  /** يشرح لمن لا يرى المشروع كاملاً ما يُعرض له (مستوى الرؤية من الخادم، وتُمنح صلاحياته من صفحة الأدوار) */
  viewNote = computed(() => {
    const what =
      { 2: 'مراحل قسمك ومهامها وفريق قسمك', 3: 'مهام مكتبك وموظفيه وفريق مكتبك، ومراحل قسمك' }[
        this.project()?.viewLevel as 2 | 3
      ] ?? 'مراحل قسمك ومهامك وزملاء مكتبك';
    return `تُعرض لك في هذا المشروع ${what} فقط. الرؤية الكاملة بصلاحية «رؤية المشروع كاملاً».`;
  });

  // ─────────── الإصدار (V2…): أُعيد فتح المشروع بعد تسليمه ───────────
  reopened = computed(() => isReopened(this.project()));
  versionLabel = computed(() => versionBadge(this.project()) ?? '');
  /** إعادة الفتح التي بدأت الإصدار الحالي: من أعاد فتحه ومتى ولماذا */
  revision = computed(() => {
    const p = this.project();
    return p?.versionHistory?.find((r) => r.version === p.version) ?? null;
  });
  nextVersion = computed(() => `V${(this.project()?.version ?? 1) + 1}`);
  phaseName = computed(() => {
    const p = this.project();
    return p ? phaseLabel(p) : '';
  });
  readonly today = localDateInput();

  /** إعادة الجودة القائمة (أُعيد بعد آخر إحالة) ورفض تسليم قديم أعاده إلى الأقسام: ملاحظتان في عمل الأقسام */
  qualityReturned = computed(() => {
    const p = this.project();
    return !!p && qualityReturnPending(p);
  });
  /** اعتمده ضبط الجودة وينتظر توقيع رئيس الفرع (2026-12-12): المراحل مقفلة */
  awaitingBranchHead = computed(() => {
    const p = this.project();
    return !!p && qualityAwaitingBranchHead(p);
  });
  /** أعاد رئيس الفرع الاعتماد بعد آخر إحالة والمشروع عند الجودة بلا اعتماد: السبب ووقته */
  branchHeadReturned = computed(() => {
    const p = this.project();
    return p ? qualityBranchHeadReturn(p) : null;
  });
  /** سطرا توقيع اعتماد الجودة (ضبط الجودة ثم رئيس الفرع) بترتيبهما */
  qualityApprovals = computed(() =>
    [...(this.project()?.qualityApprovals ?? [])].sort((a, b) => a.sortOrder - b.sortOrder),
  );
  /** ما ينتج عن توقيع رئيس الفرع: الانتقال إلى الجدول الزمني، أو اكتمال إصدار بعد الأول */
  branchHeadOutcome = computed(() =>
    this.reopened()
      ? `يكمل الإصدار ${this.versionLabel()}`
      : 'ينقل المشروع إلى الجدول الزمني لتنفيذ المشروع',
  );
  qualityApprovalsHint = computed(
    () =>
      `يعتمد قسم ضبط الجودة بتوقيعه ثم يوقّع رئيس الفرع: توقيعه ${this.branchHeadOutcome()}، ` +
      'وإعادته (بسبب) ترجعه إلى ضبط الجودة ليعتمد من جديد.',
  );
  /** مرحلة «تقرير ضبط الجودة» الإلزامية مفتوحة: لا اعتماد للجودة حتى يُرفع التقرير وتُغلق المرحلة */
  qualityReportOpen = computed(() =>
    (this.project()?.stages ?? []).some(
      (s) => s.isQualityReport && s.status !== StudyStageStatus.Closed,
    ),
  );
  handoverRejected = computed(() => {
    const p = this.project();
    return p ? handoverRejection(p) : null;
  });
  /** رفض المخطط القائم (الخطوة 3): السبب ومن رفض */
  scheduleReturned = computed(() => {
    const p = this.project();
    return p ? scheduleRejection(p) : null;
  });
  /** موقّعو المخطط بحسب المسار، ومن يؤكد التسليم (لنصوص الخطوات الأخيرة) */
  scheduleSigners = computed(() => scheduleSigners(this.project()?.track));
  readonly handoverConfirmers = HANDOVER_CONFIRMERS;

  /** الإرفاق: تعديل المشروع، وأن لا يكون ملغى */
  canAttach = computed(() => {
    const p = this.project();
    return !!p && p.status !== 4 && this.auth.hasPermission(AppPermission.EditStudyProject);
  });
  logKey = computed(() => [this.logVersion(), this.project()]);

  /** رقم الرد RSP لبطاقة «إشعار الرد» في السلسلة */
  responseNumber = responseNumberSignal(() => this.project()?.chain);

  constructor() {
    // التحديث اللحظي: أي حفظ من أي مستخدم في هذه المجالات يعيد تحميل الصفحة
    liveReload('studies', () => this.load(), { keys: () => [`StudyProject:${this.id()}`] });
    this.route.paramMap.pipe(takeUntilDestroyed()).subscribe((p) => {
      this.id.set(Number(p.get('id')));
      this.project.set(null);
      this.tasks.set([]);
      this.tasksTruncated.set(null);
      this.load();
    });
    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe((p) => {
      const wanted = p.get('tab') as Tab | null;
      this.tab.set(wanted && TABS.some((t) => t.key === wanted) ? wanted : 'stages');
    });
  }

  setTab(tab: Tab) {
    this.router.navigate([], {
      queryParams: { tab: tab === 'stages' ? null : tab },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  load() {
    const id = this.id();
    this.latest(
      forkJoin({ project: this.service.get(id), tasks: this.service.projectTasks(id) }),
      this.loading,
      this.error,
      (r) => {
        this.project.set(r.project);
        this.tasks.set(r.tasks.tasks);
        this.logVersion.update((v) => v + 1);
        this.tasksTruncated.set(r.tasks.truncated ? r.tasks.total : null);
      },
    );
  }

  /** عملية على المراحل والمهام نجحت: يُعاد تحميل المشروع ومهامه */
  reload() {
    this.load();
  }

  teamUpdated(p: StudyProject) {
    this.project.set(p);
    this.logVersion.update((v) => v + 1);
  }
  /** رفع ملف المخطط أو تأكيده: تفاصيل المشروع المحدَّثة (الخطوة وأعلام المخطط تتغيّر) */
  scheduleUpdated(p: StudyProject) {
    if (this.id() === p.id) {
      this.project.set(p);
      this.logVersion.update((v) => v + 1);
    }
  }
  decided() {
    this.toast.success('حُفظ القرار', 'save');
    this.load();
  }

  edited(p: StudyProject) {
    this.dialog.set(null);
    this.project.set(p);
    this.toast.success('تم الحفظ', 'save');
    this.logVersion.update((v) => v + 1);
  }

  /** نتيجة إجراء على المشروع: يُعرض المشروع المحدَّث ويُعاد تحميل مهامه وسجله */
  private updated(p: StudyProject, message: string, action?: ActionKind) {
    this.dialog.set(null);
    this.toast.success(message, action);
    if (this.id() === p.id) {
      this.project.set(p);
      this.load();
    }
  }

  async referToQuality(p: StudyProject) {
    if (
      !(await this.confirm.ask(
        `إحالة المشروع «${p.code}» إلى ضبط الجودة؟ تُقفل مراحل العمل، ويصبح قسم ضبط الجودة مشاركاً ويضيف مراحله ومهامها.`,
        'إحالة',
        undefined,
        'send',
      )) ||
      this.id() !== p.id
    )
      return;
    this.run('refer', this.service.referToQuality(p.id), (u) =>
      this.updated(u, 'أُحيل المشروع إلى ضبط الجودة', 'send'),
    );
  }

  async approveQuality(p: StudyProject) {
    if (
      !(await this.confirm.ask(
        `اعتماد خطوة ضبط الجودة للمشروع «${p.code}» بتوقيعك؟ يُرسل بعدها لتوقيع رئيس الفرع، ولا تُعدَّل المراحل حتى يوقّعه أو يعيده.`,
        'اعتماد',
        undefined,
        'save',
      )) ||
      this.id() !== p.id
    )
      return;
    this.run('approve', this.service.approveQuality(p.id), (u) =>
      this.updated(u, 'اعتُمدت خطوة ضبط الجودة وأُرسلت لتوقيع رئيس الفرع', 'save'),
    );
  }

  /** رئيس الفرع يوقّع اعتماد ضبط الجودة: ينتقل المشروع إلى الجدول الزمني (2026-12-12)، أو يكتمل إن أُعيد فتحه (V2…) */
  async approveQualityAsBranchHead(p: StudyProject) {
    const version = versionBadge(p);
    if (
      !(await this.confirm.ask(
        `توقيع اعتماد ضبط الجودة للمشروع «⁦${p.code}⁩» بصفتك رئيس الفرع؟ ` +
          (version
            ? `يكتمل الإصدار ${version} بتوقيعك وتُقفل مراحله ومخططاته.`
            : 'ينتقل المشروع إلى الجدول الزمني لتنفيذ المشروع ويُشعَر التخطيط وإدارة المشاريع.'),
        'توقيع',
        undefined,
        'save',
      )) ||
      this.id() !== p.id
    )
      return;
    this.run('branchHeadApprove', this.service.approveQualityAsBranchHead(p.id), (u) =>
      this.updated(
        u,
        version ? `وُقِّع الاعتماد واكتمل الإصدار ${version}` : 'وُقِّع اعتماد ضبط الجودة',
        'save',
      ),
    );
  }

  /** تعديل تاريخ نهاية المشروع بسبب يُحفظ في «تعديلات المدة» (2026-12-20) */
  changeEndDate(p: StudyProject, v: DateReason) {
    this.run(
      'endDate',
      this.service.changeProjectEndDate(p.id, {
        endDate: v.date,
        reason: v.reason,
        rowVersion: p.rowVersion,
      }),
      (u) => this.updated(u, 'عُدِّل تاريخ نهاية المشروع', 'save'),
    );
  }

  /** إعادة فتح المشروع المسلَّم كإصدار جديد: يعود إلى عمل الأقسام بنهاية جديدة ومراحله السابقة مغلقة (2026-12-20) */
  reopenProject(p: StudyProject, v: DateReason) {
    this.run(
      'reopen',
      this.service.reopen(p.id, { reason: v.reason, plannedEndDate: v.date }),
      (u) => {
        this.updated(u, `أُعيد فتح المشروع كإصدار ${versionBadge(u) ?? ''}`.trim(), 'reactivate');
        if (this.id() === u.id) this.setTab('stages');
      },
    );
  }

  returnQualityAsBranchHead(reason: string) {
    this.run('branchHeadReturn', this.service.returnQualityAsBranchHead(this.id(), reason), (u) =>
      this.updated(u, 'أُعيد الاعتماد إلى ضبط الجودة', 'reactivate'),
    );
  }

  /**
   * تأكيد رفع الجدول الزمني لتنفيذ المشروع (من الترويسة): تبدأ تواقيع اعتماده من أولها (2026-12-10)، فيبقى المستخدم في تبويب المخطط
   * ليرى جدول التواقيع (الطباعة والأرشفة بعد اكتمالها).
   */
  async submitSchedule(p: StudyProject) {
    if (
      !(await this.confirm.ask(
        `تأكيد رفع الجدول الزمني لتنفيذ المشروع «⁦${p.code}⁩»؟ بعده يُعتمد بتواقيع ${scheduleSigners(p.track)}، ` +
          'ولا يُستبدل أثناءها إلا ملف XML.',
        'تأكيد',
        undefined,
        'send',
      )) ||
      this.id() !== p.id ||
      this.scheduleUploading()
    )
      return;
    this.run('schedule', this.service.submitSchedule(p.id), (u) => {
      this.updated(u, 'أُكّد الجدول الزمني لتنفيذ المشروع وأُرسل لتواقيع الاعتماد', 'send');
      if (this.showSchedule()) this.setTab('schedule');
    });
  }

  /** الموقّع الذي حان دوره يوافق على المخطط (اكتمال التواقيع = اعتماده وإشعار مكتب الطباعة) */
  async approveSchedule(p: StudyProject) {
    if (
      !(await this.confirm.ask(
        `اعتماد الجدول الزمني لتنفيذ المشروع «⁦${p.code}⁩» بتوقيعك؟`,
        'اعتماد',
        undefined,
        'save',
      )) ||
      this.id() !== p.id
    )
      return;
    this.run('scheduleApprove', this.service.approveSchedule(p.id), (u) =>
      this.updated(u, 'وُقِّع اعتماد الجدول', 'save'),
    );
  }

  returnSchedule(reason: string) {
    this.run('scheduleReturn', this.service.returnSchedule(this.id(), reason), (u) =>
      this.updated(u, 'أُعيد الجدول إلى التخطيط وإدارة المشاريع', 'reactivate'),
    );
  }

  returnFromQuality(reason: string) {
    this.run('qualityReturn', this.service.returnFromQuality(this.id(), reason), (u) =>
      this.updated(u, 'أُعيد المشروع إلى الأقسام', 'reactivate'),
    );
  }

  cancelProject(reason: string) {
    this.run('cancel', this.service.cancel(this.id(), reason), (p) => {
      this.project.set(p);
      this.dialog.set(null);
      this.toast.success('أُلغي المشروع');
      this.logVersion.update((v) => v + 1);
    });
  }

  async reactivateProject(project: StudyProject) {
    if (
      !(await this.confirm.ask(
        `إعادة تفعيل المشروع «${project.code}» وإعادته إلى حالة «جارٍ»؟`,
        'إعادة تفعيل',
        undefined,
        'reactivate',
      ))
    )
      return;
    if (this.id() !== project.id || this.busy()) return;
    this.run('reactivate', this.service.reactivate(project.id), (updated) => {
      this.toast.success('أُعيد تفعيل المشروع', 'reactivate');
      if (this.id() !== updated.id) return;
      this.project.set(updated);
      this.load();
    });
  }

  async remove() {
    const id = this.id();
    if (
      !(await this.confirm.ask(
        `حذف المشروع «${this.project()?.code}»؟ لا يُحذف مشروع له مهام أو مخططات أو مرفقات.`,
        'حذف',
        undefined,
        'delete',
      )) ||
      this.id() !== id
    )
      return;
    this.run('delete', this.service.remove(id), () => {
      this.toast.success('حُذف المشروع', 'delete');
      this.router.navigate(['/studies/projects']);
    });
  }

  private run<T>(action: keyof typeof this.pending, call: Observable<T>, done: (value: T) => void) {
    if (!this.busy()) trackRequest(call, this.pending[action], this.actionError, done);
  }
}
