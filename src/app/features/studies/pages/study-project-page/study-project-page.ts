import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, signal, untracked, viewChild } from '@angular/core';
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
import { StudyPageSkeleton } from '../../components/study-page-skeleton';
import { Icon } from '@shared/ui/icon';
import { ToastService } from '@shared/ui/toast.service';
import { latestRequest, trackRequest } from '@shared/ui/track-request';
import { StudyApprovalsPanel } from '../../components/approvals-panel';
import { StudyProgress } from '../../components/progress-bar';
import { StudyProjectFormDialog } from '../../components/project-form-dialog';
import { StudyProjectDrawingsPanel } from '../../components/project-drawings-panel';
import { StudyProjectStagesPanel } from '../../components/project-stages-panel';
import { StudyProjectTeamPanel } from '../../components/project-team-panel';
import { StudyProjectSchedulePanel } from '../../components/project-schedule-panel';
import { StudyReasonDialog } from '../../components/reason-dialog';
import { StudyActivity } from '../../components/study-activity';
import { StudyAttachments } from '../../components/study-attachments';
import { StudyChainView } from '../../components/study-chain';
import { StudyGantt } from '../../components/study-gantt';
import { StudyStatusChip } from '../../components/study-status-chip';
import { StudyAccess } from '../../data-access/study-access';
import { StudyDocumentsService } from '../../data-access/study-documents.service';
import { StudyChainMemory } from '../../data-access/study-chain-memory';
import { StudyProjectsService } from '../../data-access/study-projects.service';
import { StageTask, StudyOwnerType, StudyProject, StudyQualityPhase, StudyTrack } from '../../data-access/studies.models';
import { handoverRejection, handoverSigners, qualityReturnPending } from '../../utils/project-steps';
import { ActionButton } from '@shared/ui/action-button';
import { liveReload } from '@core/services/live-reload';

type Tab = 'stages' | 'gantt' | 'schedule' | 'team' | 'drawings' | 'more';
type Dialog = 'edit' | 'cancel' | 'qualityReturn' | null;
const TABS: { key: Tab; label: string }[] = [
  { key: 'stages', label: 'المراحل والمهام' }, { key: 'gantt', label: 'المخطط الزمني' }, { key: 'schedule', label: 'مخطط التنفيذ' },
  { key: 'team', label: 'الفريق' }, { key: 'drawings', label: 'المخططات' }, { key: 'more', label: 'التواقيع والمرفقات والسجل' }
];
const day = (v: string | null | undefined) => v ? v.slice(0, 10).replaceAll('-', '/') : '—';

/**
 * صفحة مشروع دراسة: ترويسة بنسبة الإنجاز وإجراءات المشروع، ثم تبويبات:
 * المراحل والمهام، المخطط الزمني (Gantt)، مخطط التنفيذ الزمني (PDF، وXML اختياري من Primavera P6 أو MS Project، بعد اعتماد الجودة)، الفريق،
 * والتواقيع (تسليم المشروع) والمرفقات والسجل. المشروع ومهامه يُحمَّلان معاً
 * ويُعاد تحميلهما بعد أي تغيير في المراحل والمهام؛ وعمليات الفريق تعيد المشروع كاملاً. الأعلام من الخادم.
 * بعد مخطط التنفيذ: الطباعة والأرشفة ثم تسليم المشروع في صفحتيهما (لا طلب إنجاز منفصل منذ 2026-12-05)، وتشير إليهما ملاحظة الخطوة.
 */
@Component({
  selector: 'app-study-project-page',
  imports: [ActionButton, 
    DatePipe, UtcPipe, RouterLink, ActionIcon, Alert, DeleteActionContent, StudyPageSkeleton, Icon, StudyChainView, StudyStatusChip, StudyProgress, StudyApprovalsPanel,
    StudyProjectFormDialog, StudyProjectStagesPanel, StudyProjectTeamPanel, StudyProjectDrawingsPanel, StudyProjectSchedulePanel, StudyGantt, StudyReasonDialog,
    StudyAttachments, StudyActivity
  ],
  templateUrl: './study-project-page.html',
  styleUrls: ['../../../../shared/styles/page-base.scss', '../../../../shared/styles/list-tools.scss', './study-project-page.scss']
})
export class StudyProjectPage {
  private service = inject(StudyProjectsService);
  private documents = inject(StudyDocumentsService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private toast = inject(ToastService);
  private confirm = inject(ConfirmService);
  private auth = inject(AuthService);
  private latest = latestRequest();
  private chainMemory = inject(StudyChainMemory);

  tabs = TABS;
  fmt = day;
  ownerType = 5 as StudyOwnerType;
  readonly phases = StudyQualityPhase;
  access = inject(StudyAccess).can;

  id = signal(0);
  project = signal<StudyProject | null>(null);
  /** السلسلة: من المستند متى حُمِّل، وقبله آخر سلسلة عُرضت إن كانت هذه الصفحة منها (فلا تختفي أثناء الانتقال بين خطواتها) */
  chain = computed(() => { const p = this.project(); return p ? p.chain ?? null : this.chainMemory.chainFor('project', this.id()); });
  tasks = signal<StageTask[]>([]);
  /** العدد الكلي للمهام إن قطع الخادم الرد عند حدّه (2000)، وإلا null */
  tasksTruncated = signal<number | null>(null);
  loading = signal(false);
  error = signal('');
  pending = {
    reactivate: signal(false), delete: signal(false), cancel: signal(false),
    refer: signal(false), approve: signal(false), qualityReturn: signal(false), schedule: signal(false)
  };
  busy = computed(() => Object.values(this.pending).some(p => p()));
  /** لوحة مخطط التنفيذ (إن كان تبويبها مفتوحاً): لا يُؤكَّد المخطط أثناء رفع ملف */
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
  /** مخطط التنفيذ الزمني: لمن يراه (الرؤية الكاملة) أو يرفعه — الخادم يحسبهما */
  showSchedule = computed(() => { const p = this.project(); return !!p && (p.canViewSchedule || p.canUploadSchedule); });
  visibleTabs = computed(() => TABS.filter(t => (t.key !== 'drawings' || this.showDrawings()) && (t.key !== 'schedule' || this.showSchedule())));
  /** خطوة الصفحة في السلسلة: تبويب مخطط التنفيذ خطوته، وما سواه المشروع */
  chainPage = computed(() => this.activeTab() === 'schedule' ? 'schedule' as const : 'project' as const);
  activeTab = computed<Tab>(() => {
    const t = this.tab();
    return (t === 'drawings' && !this.showDrawings()) || (t === 'schedule' && this.project() && !this.showSchedule()) ? 'stages' : t;
  });

  /** يشرح لمن لا يرى المشروع كاملاً ما يُعرض له (مستوى الرؤية من الخادم، وتُمنح صلاحياته من صفحة الأدوار) */
  viewNote = computed(() => {
    const what = { 2: 'مراحل قسمك ومهامها وفريق قسمك', 3: 'مهام مكتبك وموظفيه وفريق مكتبك، ومراحل قسمك' }[this.project()?.viewLevel as 2 | 3] ?? 'مراحل قسمك ومهامك وزملاء مكتبك';
    return `تُعرض لك في هذا المشروع ${what} فقط. الرؤية الكاملة بصلاحية «رؤية المشروع كاملاً».`;
  });

  /** إعادة الجودة القائمة (أُعيد بعد آخر إحالة) ورفض التسليم الذي أعاده إلى الأقسام: ملاحظتان في عمل الأقسام */
  qualityReturned = computed(() => { const p = this.project(); return !!p && qualityReturnPending(p); });
  handoverRejected = computed(() => { const p = this.project(); return p ? handoverRejection(p) : null; });
  /** موقّعو التسليم بحسب المسار (لنصوص الخطوتين الأخيرتين) */
  signers = computed(() => handoverSigners(this.project()?.track));

  /** الإرفاق: تعديل المشروع، وأن لا يكون ملغى */
  canAttach = computed(() => {
    const p = this.project();
    return !!p && p.status !== 4 && this.auth.hasPermission(AppPermission.EditStudyProject);
  });
  logKey = computed(() => [this.logVersion(), this.project()]);

  /** رقم الرد RSP لبطاقة «إشعار الرد» في السلسلة */
  responseNumber = signal<string | null>(null);

  constructor() {
    // التحديث اللحظي: أي حفظ من أي مستخدم في هذه المجالات يعيد تحميل الصفحة
    liveReload('studies', () => this.load(), { keys: () => [`StudyProject:${this.id()}`] });
    effect(() => {
      const p = this.project();
      untracked(() => this.documents.responseNumberOf(p?.chain).subscribe(n => this.responseNumber.set(n)));
    });
    this.route.paramMap.pipe(takeUntilDestroyed()).subscribe(p => {
      this.id.set(Number(p.get('id')));
      this.project.set(null); this.tasks.set([]); this.tasksTruncated.set(null);
      this.load();
    });
    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe(p => {
      const wanted = p.get('tab') as Tab | null;
      this.tab.set(wanted && TABS.some(t => t.key === wanted) ? wanted : 'stages');
    });
  }

  setTab(tab: Tab) {
    this.router.navigate([], { queryParams: { tab: tab === 'stages' ? null : tab }, queryParamsHandling: 'merge', replaceUrl: true });
  }

  load() {
    const id = this.id();
    this.latest(forkJoin({ project: this.service.get(id), tasks: this.service.projectTasks(id) }), this.loading, this.error, r => {
      this.project.set(r.project); this.tasks.set(r.tasks.tasks); this.logVersion.update(v => v + 1);
      this.tasksTruncated.set(r.tasks.truncated ? r.tasks.total : null);
    });
  }

  /** عملية على المراحل والمهام نجحت: يُعاد تحميل المشروع ومهامه */
  reload() { this.load(); }

  teamUpdated(p: StudyProject) { this.project.set(p); this.logVersion.update(v => v + 1); }
  /** رفع ملف المخطط أو تأكيده: تفاصيل المشروع المحدَّثة (الخطوة وأعلام المخطط تتغيّر) */
  scheduleUpdated(p: StudyProject) { if (this.id() === p.id) { this.project.set(p); this.logVersion.update(v => v + 1); } }
  decided() { this.toast.success('حُفظ القرار', 'save'); this.load(); }

  edited(p: StudyProject) { this.dialog.set(null); this.project.set(p); this.toast.success('تم الحفظ', 'save'); this.logVersion.update(v => v + 1); }

  /** نتيجة إجراء على المشروع: يُعرض المشروع المحدَّث ويُعاد تحميل مهامه وسجله */
  private updated(p: StudyProject, message: string, action?: ActionKind) {
    this.dialog.set(null);
    this.toast.success(message, action);
    if (this.id() === p.id) { this.project.set(p); this.load(); }
  }

  async referToQuality(p: StudyProject) {
    if (!await this.confirm.ask(`إحالة المشروع «${p.code}» إلى ضبط الجودة؟ تُقفل مراحل العمل، ويصبح قسم ضبط الجودة مشاركاً ويضيف مراحله ومهامها.`,
      'إحالة', undefined, 'send') || this.id() !== p.id) return;
    this.run('refer', this.service.referToQuality(p.id), u => this.updated(u, 'أُحيل المشروع إلى ضبط الجودة', 'send'));
  }

  async approveQuality(p: StudyProject) {
    if (!await this.confirm.ask(`اعتماد خطوة ضبط الجودة للمشروع «${p.code}» بتوقيعك؟ بعدها مخطط التنفيذ الزمني ثم الطباعة والأرشفة وتسليم المشروع، ولا تُعدَّل المراحل.`,
      'اعتماد', undefined, 'save') || this.id() !== p.id) return;
    this.run('approve', this.service.approveQuality(p.id), u => this.updated(u, 'اعتُمدت خطوة ضبط الجودة', 'save'));
  }

  /**
   * تأكيد رفع مخطط التنفيذ الزمني (من الترويسة): تبدأ الطباعة والأرشفة. من يرى صفحتها ينتقل إليها مباشرة
   * (طلب المستخدم: لا يعود إلى المشروع)، وغيره تُخبره رسالة بإرسالها إلى مكتب الطباعة.
   */
  async submitSchedule(p: StudyProject) {
    if (!await this.confirm.ask(`تأكيد رفع مخطط التنفيذ الزمني للمشروع «⁦${p.code}⁩»؟ بعده تُرسل المخططات إلى مكتب الطباعة والأرشفة، `
      + 'ويبقى استبدال الملفات وإضافة XML ممكناً حتى تُؤكَّد الطباعة.',
      'تأكيد', undefined, 'send') || this.id() !== p.id || this.scheduleUploading()) return;
    this.run('schedule', this.service.submitSchedule(p.id), u => {
      if (this.access().viewArchive) {
        this.toast.success('أُكّد مخطط التنفيذ الزمني — التالي: الطباعة والأرشفة', 'send');
        this.router.navigate(['/studies/projects', u.id, 'archive']);
      } else {
        this.updated(u, 'أُكّد مخطط التنفيذ الزمني، وأُرسلت المخططات إلى مكتب الطباعة والأرشفة', 'send');
      }
    });
  }

  returnFromQuality(reason: string) {
    this.run('qualityReturn', this.service.returnFromQuality(this.id(), reason), u => this.updated(u, 'أُعيد المشروع إلى الأقسام', 'reactivate'));
  }

  cancelProject(reason: string) {
    this.run('cancel', this.service.cancel(this.id(), reason), p => { this.project.set(p); this.dialog.set(null); this.toast.success('أُلغي المشروع'); this.logVersion.update(v => v + 1); });
  }

  async reactivateProject(project: StudyProject) {
    if (!await this.confirm.ask(`إعادة تفعيل المشروع «${project.code}» وإعادته إلى حالة «جارٍ»؟`, 'إعادة تفعيل', undefined, 'reactivate')) return;
    if (this.id() !== project.id || this.busy()) return;
    this.run('reactivate', this.service.reactivate(project.id), updated => {
      this.toast.success('أُعيد تفعيل المشروع', 'reactivate');
      if (this.id() !== updated.id) return;
      this.project.set(updated);
      this.load();
    });
  }

  async remove() {
    const id = this.id();
    if (!await this.confirm.ask(`حذف المشروع «${this.project()?.code}»؟ لا يُحذف مشروع له مهام أو مخططات أو مرفقات.`, 'حذف', undefined, 'delete') || this.id() !== id) return;
    this.run('delete', this.service.remove(id), () => { this.toast.success('حُذف المشروع', 'delete'); this.router.navigate(['/studies/projects']); });
  }

  private run<T>(action: keyof typeof this.pending, call: Observable<T>, done: (value: T) => void) {
    if (!this.busy()) trackRequest(call, this.pending[action], this.actionError, done);
  }
}
