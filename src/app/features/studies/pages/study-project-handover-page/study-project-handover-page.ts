import { DatePipe } from '@angular/common';
import { ManagerNamePipe } from '../../components/common/external-manager.pipe';
import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { UtcPipe } from '@shared/pipes/format.pipes';
import { Alert } from '@shared/ui/alert';
import { StudyPageSkeleton } from '../../components/common/study-page-skeleton';
import { errorMessage } from '@shared/ui/error-message';
import { Icon } from '@shared/ui/icon';
import { ToastService } from '@shared/ui/toast.service';
import { latestRequest } from '@shared/ui/track-request';
import { StudyApprovalsPanel } from '../../components/common/approvals-panel';
import { StudyArchiveDrawings } from '../../components/drawings/archive-drawings';
import { StudyProgress } from '../../components/project/progress-bar';
import { StudyProjectSchedulePanel } from '../../components/schedule/project-schedule-panel';
import { StudyChainView } from '../../components/chain/study-chain';
import { StudyStatusChip } from '../../components/common/study-status-chip';
import { StudyAccess } from '../../data-access/study-access';
import { responseNumberSignal } from '../../data-access/study-documents.service';
import { StudyChainMemory } from '../../data-access/study-chain-memory';
import { StudyProjectsService } from '../../data-access/study-projects.service';
import {
  StudyDecision,
  StudyProject,
  StudyProjectArchive,
  StudyProjectStatus,
  StudyQualityPhase,
  StudyStageStatus,
  StudyTrack,
} from '../../data-access/studies.models';
import {
  HANDOVER_CONFIRMERS,
  handoverRejection,
  isReopened,
  versionBadge,
} from '../../utils/project-steps';
import { StudyVersionBadge } from '../../components/common/version-badge';
import { ActionButton } from '@shared/ui/action-button';
import { ConfirmService } from '@shared/ui/confirm.service';
import { liveReload } from '@core/services/live-reload';
import { dayText } from '@core/utils/format';

type Tab = 'stages' | 'team' | 'schedule' | 'drawings';
const TABS: { key: Tab; label: string }[] = [
  { key: 'stages', label: 'المراحل' },
  { key: 'team', label: 'الفريق' },
  { key: 'schedule', label: 'الجدول الزمني لتنفيذ المشروع' },
  { key: 'drawings', label: 'المخططات' },
];
/** حالة التسليم للافتة أعلى الصفحة */
export type HandoverState =
  'cancelled' | 'reopened' | 'delivered' | 'awaiting' | 'rejected' | 'notYet';

/**
 * صفحة «تسليم المشروع»: ملف المشروع للقراءة ثم «تأكيد التسليم» (2026-12-10: تأكيد واحد بدل التواقيع، بلا رفض).
 * بعد تأكيد الطباعة والأرشفة (الخطوة 5) يؤكد الديوان أو التنسيق والارتباط (ConfirmStudyProjectHandover، canConfirmHandover)
 * فيكتمل المشروع. المشاريع التي سُلِّمت بالتواقيع قبل التغيير تعرض سطورها (approvals) للقراءة فقط.
 * مشروع أُعيد فتحه (V2…): الصفحة سجلّ تسليم الإصدار الأول؛ ما بعده يكتمل بتوقيع رئيس الفرع بلا تسليم.
 * تفاصيل المشروع (StudyProjects/Get) ومخططاته من صفحة الأرشفة إن أمكن رؤيتها (وإلا يُخفى تبويبها).
 */
@Component({
  selector: 'app-study-project-handover-page',
  imports: [
    DatePipe,
    UtcPipe,
    ManagerNamePipe,
    RouterLink,
    Alert,
    ActionButton,
    StudyPageSkeleton,
    Icon,
    StudyChainView,
    StudyStatusChip,
    StudyVersionBadge,
    StudyProgress,
    StudyApprovalsPanel,
    StudyProjectSchedulePanel,
    StudyArchiveDrawings,
  ],
  templateUrl: './study-project-handover-page.html',
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/list-tools.scss',
    './study-project-handover-page.scss',
  ],
})
export class StudyProjectHandoverPage {
  private service = inject(StudyProjectsService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private toast = inject(ToastService);
  private confirm = inject(ConfirmService);
  private latest = latestRequest();
  private archiveCall?: Subscription;
  private chainMemory = inject(StudyChainMemory);

  access = inject(StudyAccess).can;
  fmt = dayText;
  readonly phases = StudyQualityPhase;

  id = signal(0);
  project = signal<StudyProject | null>(null);
  /** السلسلة: من المستند متى حُمِّل، وقبله آخر سلسلة عُرضت إن كانت هذه الصفحة منها (فلا تختفي أثناء الانتقال بين خطواتها) */
  chain = computed(() => {
    const p = this.project();
    return p ? (p.chain ?? null) : this.chainMemory.chainFor('handover', this.id());
  });
  loading = signal(false);
  error = signal('');
  responseNumber = responseNumberSignal(() => this.project()?.chain);

  /** مخططات المشروع وملفاتها (Archive/{id})؛ null ما لم تُحمَّل، وتُخفى لمن لا يراها (403) */
  archive = signal<StudyProjectArchive | null>(null);
  archiveHidden = signal(false);
  archiveError = signal('');

  tab = signal<Tab>('stages');

  regional = computed(() => this.project()?.track === StudyTrack.Coordination);
  readonly confirmers = HANDOVER_CONFIRMERS;
  /** رفض تسليم قديم (قبل 2026-12-10) أعاد المشروع إلى الأقسام */
  rejection = computed(() => {
    const p = this.project();
    return p ? handoverRejection(p) : null;
  });
  /** سطور التسليم القديمة بلا توقيع (لا تُنشأ سطور جديدة، ولا يُوقَّع على المعلّق منها) */
  readonlyApprovals = computed(() =>
    (this.project()?.approvals ?? []).map((a) => ({ ...a, canDecide: false })),
  );
  /** أُعيد فتح المشروع بعد تسليمه: خطوات الإغلاق المعروضة كلها من الإصدار الأول وقد تمت */
  reopened = computed(() => isReopened(this.project()));
  versionLabel = computed(() => versionBadge(this.project()) ?? '');
  /** بلغ المشروع الخطوة (أو بلغها إصداره الأول) */
  reached(phase: StudyQualityPhase) {
    return this.reopened() || (this.project()?.qualityPhase ?? 0) >= phase;
  }
  /** اكتملت تواقيع المخطط الزمني (الخطوة 4 مع scheduleApprovedAt، أو ما بعدها) */
  scheduleApproved = computed(() => {
    const p = this.project();
    return (
      !!p &&
      (this.reopened() ||
        p.qualityPhase === StudyQualityPhase.Archived ||
        (p.qualityPhase === StudyQualityPhase.ScheduleUploaded && !!p.scheduleApprovedAt))
    );
  });
  confirming = signal(false);
  actionError = signal('');
  /** من وقّع التسليم (الموافقات) بالترتيب — للافتة «سُلِّم» */
  signedBy = computed(() =>
    (this.project()?.approvals ?? [])
      .filter(
        (a) =>
          a.decision === StudyDecision.Approved || a.decision === StudyDecision.ApprovedWithNotes,
      )
      .sort((a, b) => a.sortOrder - b.sortOrder),
  );
  signedByText = computed(() =>
    this.signedBy()
      .map((a) => (a.signerName ? `${a.signerRoleName} (${a.signerName})` : a.signerRoleName))
      .join(' ← '),
  );

  state = computed<HandoverState>(() => {
    const p = this.project();
    if (!p) return 'notYet';
    if (p.status === StudyProjectStatus.Cancelled) return 'cancelled';
    if (this.reopened()) return 'reopened';
    if (p.status === StudyProjectStatus.Completed) return 'delivered';
    if (p.qualityPhase === StudyQualityPhase.Archived) return 'awaiting';
    return this.rejection() ? 'rejected' : 'notYet';
  });

  /** مراحل العمل والجودة (مراحل المستندات تُغلق مع إنشاء المشروع فلا تُراجع هنا) */
  stages = computed(() =>
    [...(this.project()?.stages ?? [])]
      .filter((s) => s.linkedDocument === 0)
      .sort((a, b) => a.sortOrder - b.sortOrder),
  );
  documentStages = computed(
    () => (this.project()?.stages ?? []).filter((s) => s.linkedDocument !== 0).length,
  );
  workStages = computed(() => this.stages().filter((s) => !s.isQualityControl));
  closedWork = computed(
    () => this.workStages().filter((s) => s.status === StudyStageStatus.Closed).length,
  );
  members = computed(() =>
    (this.project()?.departments ?? []).reduce((n, d) => n + d.members.length, 0),
  );

  showSchedule = computed(() => {
    const p = this.project();
    return !!p && (p.canViewSchedule || p.canUploadSchedule);
  });
  showDrawings = computed(() => this.access().viewArchive && !this.archiveHidden());
  visibleTabs = computed(() =>
    TABS.filter(
      (t) =>
        (t.key !== 'schedule' || this.showSchedule()) &&
        (t.key !== 'drawings' || this.showDrawings()),
    ),
  );
  activeTab = computed<Tab>(() =>
    this.visibleTabs().some((t) => t.key === this.tab()) ? this.tab() : 'stages',
  );

  constructor() {
    // التحديث اللحظي: أي حفظ من أي مستخدم في هذه المجالات يعيد تحميل الصفحة
    liveReload('studies', () => this.load(), { keys: () => [`StudyProject:${this.id()}`] });
    this.route.paramMap.pipe(takeUntilDestroyed()).subscribe((p) => {
      this.id.set(Number(p.get('id')));
      this.project.set(null);
      this.archive.set(null);
      this.archiveHidden.set(false);
      this.archiveError.set('');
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
    this.latest(this.service.get(this.id()), this.loading, this.error, (p) => {
      this.project.set(p);
      this.loadArchive();
    });
  }

  /** المخططات من صفحة الأرشفة: لمن يراها فقط؛ 403 (خارج حدّه) يخفي تبويبها بلا رسالة */
  loadArchive() {
    if (!this.access().viewArchive) return;
    this.archiveCall?.unsubscribe();
    this.archiveError.set('');
    const id = this.id();
    this.archiveCall = this.service.archive(id).subscribe({
      next: (a) => {
        if (this.id() === id) this.archive.set(a);
      },
      error: (e) => {
        if ((e as { status?: number } | null)?.status === 403) this.archiveHidden.set(true);
        else this.archiveError.set(errorMessage(e, 'تعذّر تحميل المخططات'));
      },
    });
  }

  /** «تأكيد التسليم» بعد نافذة تأكيد: يكتمل المشروع ويُعرض من أكّد ومتى (بلا رفض) */
  async confirmHandover(p: StudyProject) {
    if (
      !(await this.confirm.ask(
        `تأكيد تسليم المشروع «⁦${p.code}⁩»؟ يكتمل المشروع بتأكيدك، ولا رجعة فيه.`,
        'تأكيد التسليم',
        undefined,
        'save',
      )) ||
      this.id() !== p.id ||
      this.confirming()
    )
      return;
    this.confirming.set(true);
    this.actionError.set('');
    this.service.confirmHandover(p.id).subscribe({
      next: (u) => {
        this.confirming.set(false);
        this.toast.success('أُكّد تسليم المشروع', 'save');
        if (this.id() === u.id) {
          this.project.set(u);
          this.load();
        }
      },
      error: (e) => {
        this.confirming.set(false);
        this.actionError.set(errorMessage(e, 'تعذّر تأكيد التسليم'));
      },
    });
  }

  decided() {
    this.toast.success('حُفظ القرار', 'save');
    this.load();
  }
  scheduleUpdated(p: StudyProject) {
    if (this.id() === p.id) this.project.set(p);
  }
}
