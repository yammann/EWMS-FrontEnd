import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { UtcPipe } from '@shared/pipes/format.pipes';
import { ActionButton } from '@shared/ui/action-button';
import { Alert } from '@shared/ui/alert';
import { ConfirmService } from '@shared/ui/confirm.service';
import { StudyPageSkeleton } from '../../components/study-page-skeleton';
import { Icon } from '@shared/ui/icon';
import { ToastService } from '@shared/ui/toast.service';
import { latestRequest, trackRequest } from '@shared/ui/track-request';
import { StudyArchiveDrawings, archiveTally } from '../../components/archive-drawings';
import { StudyChainView } from '../../components/study-chain';
import { StudyStatusChip } from '../../components/study-status-chip';
import { StudyAccess } from '../../data-access/study-access';
import { StudyDocumentsService } from '../../data-access/study-documents.service';
import { StudyChainMemory } from '../../data-access/study-chain-memory';
import { StudyProjectsService } from '../../data-access/study-projects.service';
import { StudyProjectArchive, StudyProjectStatus, StudyQualityPhase } from '../../data-access/studies.models';
import { handoverSigners } from '../../utils/project-steps';
import { liveReload } from '@core/services/live-reload';

/**
 * صفحة «الطباعة والأرشفة» لمشروع (2026-12-05): بعد تأكيد مخطط التنفيذ الزمني يطبع مكتب الطباعة والأرشفة مخططات المشروع
 * (PDF والصور من المتصفح، وغيرها يُنزَّل)، ثم يؤكد «تمّت الطباعة والأرشفة» فتُقفل المخططات ويُرسل تسليم المشروع للتوقيع تلقائياً
 * وينتقل إلى صفحة التسليم. تفتحها صلاحية عرض المخططات أو صلاحية المكتب (قد لا يملك عرض المشاريع)، وقبل الخطوة 4 للقراءة فقط.
 */
@Component({
  selector: 'app-study-project-archive-page',
  imports: [DatePipe, UtcPipe, RouterLink, ActionButton, Alert, StudyPageSkeleton, Icon, StudyChainView, StudyStatusChip, StudyArchiveDrawings],
  templateUrl: './study-project-archive-page.html',
  styleUrls: ['../../../../shared/styles/page-base.scss', '../../../../shared/styles/list-tools.scss', './study-project-archive-page.scss']
})
export class StudyProjectArchivePage {
  private service = inject(StudyProjectsService);
  private documents = inject(StudyDocumentsService);
  private router = inject(Router);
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
  chain = computed(() => { const a = this.archive(); return a ? a.chain ?? null : this.chainMemory.chainFor('archive', this.id()); });
  loading = signal(false);
  error = signal('');
  confirming = signal(false);
  actionError = signal('');
  responseNumber = signal<string | null>(null);

  tally = computed(() => archiveTally(this.archive()?.drawings ?? []));
  signers = computed(() => handoverSigners(this.archive()?.track));

  constructor() {
    // التحديث اللحظي: أي حفظ من أي مستخدم في هذه المجالات يعيد تحميل الصفحة
    liveReload('studies', () => this.load(), { keys: () => [`StudyProject:${this.id()}`] });
    effect(() => {
      const chain = this.archive()?.chain;
      untracked(() => this.documents.responseNumberOf(chain).subscribe(n => this.responseNumber.set(n)));
    });
    inject(ActivatedRoute).paramMap.pipe(takeUntilDestroyed()).subscribe(p => {
      this.id.set(Number(p.get('id')));
      this.archive.set(null); this.actionError.set('');
      this.load();
    });
  }

  load() {
    this.latest(this.service.archive(this.id()), this.loading, this.error, a => this.archive.set(a));
  }

  /** «تمّت الطباعة والأرشفة»: بعد التأكيد ينتقل إلى صفحة التسليم (لمن يرى المشاريع؛ وإلا تبقى الصفحة محدَّثة) */
  async confirmArchive(a: StudyProjectArchive) {
    const none = this.tally().drawings === 0 ? 'لا مخططات مرفوعة لهذا المشروع. ' : '';
    // الكود لاتيني داخل نص عربي: يُعزل اتجاهه (LRI…PDI) كي لا تنقلب مقاطعه (2-26-N-…)
    if (!await this.confirm.ask(
      `${none}تأكيد طباعة مخططات المشروع «⁦${a.code}⁩» وأرشفتها؟ بعد التأكيد تُقفل المخططات وملفاتها ومخطط التنفيذ الزمني، `
        + `ويُرسل تسليم المشروع للتوقيع: ${this.signers()}.`,
      'تمّت الطباعة', 'الطباعة والأرشفة', 'send') || this.id() !== a.projectId || this.confirming()) return;
    trackRequest(this.service.confirmArchive(a.projectId), this.confirming, this.actionError, updated => {
      this.archive.set(updated);
      this.toast.success('أُكّدت الطباعة والأرشفة، وأُرسل تسليم المشروع للتوقيع', 'send');
      if (this.access().viewProjects) this.router.navigate(['/studies/projects', updated.projectId, 'handover']);
    });
  }
}
