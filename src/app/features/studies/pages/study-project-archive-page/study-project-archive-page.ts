import { DatePipe } from '@angular/common';
import { ManagerNamePipe } from '../../components/common/external-manager.pipe';
import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { UtcPipe } from '@shared/pipes/format.pipes';
import { ActionButton } from '@shared/ui/action-button';
import { Alert } from '@shared/ui/alert';
import { ConfirmService } from '@shared/ui/confirm.service';
import { StudyPageSkeleton } from '../../components/common/study-page-skeleton';
import { Icon } from '@shared/ui/icon';
import { ToastService } from '@shared/ui/toast.service';
import { latestRequest, trackRequest } from '@shared/ui/track-request';
import { StudyArchiveDrawings, archiveTally } from '../../components/drawings/archive-drawings';
import { StudyChainView } from '../../components/chain/study-chain';
import { StudyStatusChip } from '../../components/common/study-status-chip';
import { StudyAccess } from '../../data-access/study-access';
import { responseNumberSignal } from '../../data-access/study-documents.service';
import { StudyChainMemory } from '../../data-access/study-chain-memory';
import { StudyProjectsService } from '../../data-access/study-projects.service';
import {
  StudyProjectArchive,
  StudyProjectStatus,
  StudyQualityPhase,
} from '../../data-access/studies.models';
import {
  HANDOVER_CONFIRMERS,
  isReopened,
  phaseLabel,
  scheduleSigners,
  versionBadge,
} from '../../utils/project-steps';
import { StudyVersionBadge } from '../../components/common/version-badge';
import { StudyDrawingsZipButton } from '../../components/drawings/drawings-zip-button';
import { StudyQualityReportFile } from '../../components/project/quality-report-file';
import { liveReload } from '@core/services/live-reload';

/**
 * صفحة «الطباعة والأرشفة» لمشروع (2026-12-05): بعد اكتمال تواقيع الجدول الزمني لتنفيذ المشروع (2026-12-10) يطبع مكتب الطباعة والأرشفة
 * مخططات المشروع (PDF والصور من المتصفح، وغيرها يُنزَّل، وكلها بملف ZIP)، ثم يؤكد «تمّت الطباعة والأرشفة» فتُقفل المخططات
 * ويصبح المشروع بانتظار تأكيد التسليم من الديوان أو التنسيق والارتباط (لا تُفتح صفحة التسليم تلقائياً). تفتحها صلاحية عرض
 * المخططات أو صلاحية المكتب (قد لا يملك عرض المشاريع)، وقبل اكتمال التواقيع للقراءة فقط.
 * مشروع أُعيد فتحه (V2…): الصفحة سجلّ طباعة الإصدار الأول، ولا طباعة ولا أرشفة لما بعده.
 */
@Component({
  selector: 'app-study-project-archive-page',
  imports: [
    DatePipe,
    UtcPipe,
    ManagerNamePipe,
    RouterLink,
    ActionButton,
    Alert,
    StudyPageSkeleton,
    Icon,
    StudyChainView,
    StudyStatusChip,
    StudyVersionBadge,
    StudyArchiveDrawings,
    StudyDrawingsZipButton,
    StudyQualityReportFile,
  ],
  templateUrl: './study-project-archive-page.html',
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/list-tools.scss',
    './study-project-archive-page.scss',
  ],
})
export class StudyProjectArchivePage {
  private service = inject(StudyProjectsService);
  private toast = inject(ToastService);
  private confirm = inject(ConfirmService);
  private latest = latestRequest();
  private chainMemory = inject(StudyChainMemory);

  access = inject(StudyAccess).can;
  readonly phases = StudyQualityPhase;
  readonly statuses = StudyProjectStatus;

  id = signal(0);
  archive = signal<StudyProjectArchive | null>(null);
  /** السلسلة: من المستند متى حُمِّل، وقبله آخر سلسلة عُرضت إن كانت هذه الصفحة منها (فلا تختفي أثناء الانتقال بين خطواتها) */
  chain = computed(() => {
    const a = this.archive();
    return a ? (a.chain ?? null) : this.chainMemory.chainFor('archive', this.id());
  });
  loading = signal(false);
  error = signal('');
  confirming = signal(false);
  actionError = signal('');
  responseNumber = responseNumberSignal(() => this.archive()?.chain);

  tally = computed(() => archiveTally(this.archive()?.drawings ?? []));
  readonly confirmers = HANDOVER_CONFIRMERS;
  scheduleSigners = computed(() => scheduleSigners(this.archive()?.track));
  /** الإصدار من السلسلة. أُعيد فتح المشروع (V2…): الطباعة والأرشفة سجلّ إصداره الأول ولا تُعاد */
  version = computed(() => ({ version: this.archive()?.chain?.projectVersion ?? 1 }));
  reopened = computed(() => isReopened(this.version()));
  versionLabel = computed(() => versionBadge(this.version()) ?? '');
  phaseName = computed(() => {
    const a = this.archive();
    return a ? phaseLabel({ ...a, ...this.version() }) : '';
  });

  constructor() {
    // التحديث اللحظي: أي حفظ من أي مستخدم في هذه المجالات يعيد تحميل الصفحة
    liveReload('studies', () => this.load(), { keys: () => [`StudyProject:${this.id()}`] });
    inject(ActivatedRoute)
      .paramMap.pipe(takeUntilDestroyed())
      .subscribe((p) => {
        this.id.set(Number(p.get('id')));
        this.archive.set(null);
        this.actionError.set('');
        this.load();
      });
  }

  load() {
    this.latest(this.service.archive(this.id()), this.loading, this.error, (a) =>
      this.archive.set(a),
    );
  }

  /**
   * «تمّت الطباعة والأرشفة»: تبقى الصفحة محدَّثة (2026-12-10: لا تواقيع تُرسل، فلا تُفتح صفحة التسليم تلقائياً)، ويصبح المشروع
   * بانتظار تأكيد التسليم من الديوان أو التنسيق والارتباط.
   */
  async confirmArchive(a: StudyProjectArchive) {
    const none = this.tally().drawings === 0 ? 'لا مخططات مرفوعة لهذا المشروع. ' : '';
    // الكود لاتيني داخل نص عربي: يُعزل اتجاهه (LRI…PDI) كي لا تنقلب مقاطعه (2-26-N-…)
    if (
      !(await this.confirm.ask(
        `${none}تأكيد طباعة مخططات المشروع «⁦${a.code}⁩» وأرشفتها؟ بعد التأكيد تُقفل المخططات وملفاتها والجدول الزمني لتنفيذ المشروع، ` +
          `ثم يؤكد ${this.confirmers} التسليم.`,
        'تمّت الطباعة',
        'الطباعة والأرشفة',
        'send',
      )) ||
      this.id() !== a.projectId ||
      this.confirming()
    )
      return;
    trackRequest(
      this.service.confirmArchive(a.projectId),
      this.confirming,
      this.actionError,
      (updated) => {
        this.archive.set(updated);
        this.toast.success(
          `أُكّدت الطباعة والأرشفة — المشروع بانتظار تأكيد التسليم من ${this.confirmers}`,
          'send',
        );
      },
    );
  }
}
