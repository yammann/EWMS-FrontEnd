import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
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
import { EmptyState } from '@shared/ui/empty-state';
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
import { StudyProjectsService } from '../../data-access/study-projects.service';
import { StageTask, StudyOwnerType, StudyProject, StudyTrack } from '../../data-access/studies.models';
import { ActionButton } from '@shared/ui/action-button';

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
 * والتواقيع والمرفقات والسجل. المشروع ومهامه يُحمَّلان معاً
 * ويُعاد تحميلهما بعد أي تغيير في المراحل والمهام؛ وعمليات الفريق تعيد المشروع كاملاً. الأعلام من الخادم.
 */
@Component({
  selector: 'app-study-project-page',
  imports: [ActionButton, 
    DatePipe, UtcPipe, RouterLink, ActionIcon, Alert, DeleteActionContent, EmptyState, Icon, StudyChainView, StudyStatusChip, StudyProgress, StudyApprovalsPanel,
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

  tabs = TABS;
  fmt = day;
  ownerType = 5 as StudyOwnerType;
  access = inject(StudyAccess).can;

  id = signal(0);
  project = signal<StudyProject | null>(null);
  tasks = signal<StageTask[]>([]);
  /** العدد الكلي للمهام إن قطع الخادم الرد عند حدّه (2000)، وإلا null */
  tasksTruncated = signal<number | null>(null);
  loading = signal(false);
  error = signal('');
  pending = {
    send: signal(false), reactivate: signal(false), delete: signal(false), cancel: signal(false),
    refer: signal(false), approve: signal(false), qualityReturn: signal(false)
  };
  busy = computed(() => Object.values(this.pending).some(p => p()));
  actionError = signal('');
  dialog = signal<Dialog>(null);
  tab = signal<Tab>('stages');
  logVersion = signal(0);

  /** مسار التنسيق (فرع جغرافي): بلا أمر بدء ولا مخططات */
  regional = computed(() => this.project()?.track === StudyTrack.Coordination);
  /** المخططات: لمن يملك عرضها، ولا تظهر لمشروع فرع جغرافي */
  private showDrawings = computed(() => this.access().viewDrawings && !this.regional());
  /** مخطط التنفيذ الزمني: لمن يراه (الرؤية الكاملة) أو يرفعه — الخادم يحسبهما */
  showSchedule = computed(() => { const p = this.project(); return !!p && (p.canViewSchedule || p.canUploadSchedule); });
  visibleTabs = computed(() => TABS.filter(t => (t.key !== 'drawings' || this.showDrawings()) && (t.key !== 'schedule' || this.showSchedule())));
  activeTab = computed<Tab>(() => {
    const t = this.tab();
    return (t === 'drawings' && !this.showDrawings()) || (t === 'schedule' && this.project() && !this.showSchedule()) ? 'stages' : t;
  });

  /** يشرح لمن لا يرى المشروع كاملاً ما يُعرض له (مستوى الرؤية من الخادم، وتُمنح صلاحياته من صفحة الأدوار) */
  viewNote = computed(() => {
    const what = { 2: 'مراحل قسمك ومهامها وفريق قسمك', 3: 'مهام مكتبك وموظفيه وفريق مكتبك، ومراحل قسمك' }[this.project()?.viewLevel as 2 | 3] ?? 'مراحل قسمك ومهامك وزملاء مكتبك';
    return `تُعرض لك في هذا المشروع ${what} فقط. الرؤية الكاملة بصلاحية «رؤية المشروع كاملاً».`;
  });

  /** الإرفاق: تعديل المشروع، وأن لا يكون ملغى */
  canAttach = computed(() => {
    const p = this.project();
    return !!p && p.status !== 4 && this.auth.hasPermission(AppPermission.EditStudyProject);
  });
  logKey = computed(() => [this.logVersion(), this.project()]);

  /** رقم الرد RSP لبطاقة «إشعار الرد» في السلسلة */
  responseNumber = signal<string | null>(null);

  constructor() {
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
  /** رفع ملف المخطط أو تأكيده: تفاصيل المشروع المحدَّثة (أعلام طلب الإنجاز تتغيّر) */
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
    if (!await this.confirm.ask(`اعتماد خطوة ضبط الجودة للمشروع «${p.code}» بتوقيعك؟ بعدها يُطلب اعتماد الإنجاز، ولا تُعدَّل المراحل.`,
      'اعتماد', undefined, 'save') || this.id() !== p.id) return;
    this.run('approve', this.service.approveQuality(p.id), u => this.updated(u, 'اعتُمدت خطوة ضبط الجودة', 'save'));
  }

  returnFromQuality(reason: string) {
    this.run('qualityReturn', this.service.returnFromQuality(this.id(), reason), u => this.updated(u, 'أُعيد المشروع إلى الأقسام', 'reactivate'));
  }

  async requestCompletion() {
    const id = this.id();
    const signers = this.regional() ? 'التنسيق والارتباط ثم رئيس الفرع' : 'إدارة المشاريع ثم رئيس الفرع';
    if (!await this.confirm.ask(`إرسال إنجاز المشروع للاعتماد؟ يوقّع عليه ${signers}.`, 'إرسال', undefined, 'send') || this.id() !== id) return;
    this.run('send', this.service.requestCompletion(id), p => { this.project.set(p); this.toast.success('أُرسل الإنجاز للاعتماد', 'send'); this.logVersion.update(v => v + 1); });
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
