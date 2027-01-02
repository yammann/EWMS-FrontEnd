import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal, viewChild } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AppPermission, SITE_PAGE_ACCESS } from '@core/constants/access';
import { AuthService } from '@core/services/auth.service';
import { daysAr } from '@core/utils/arabic-count';
import { ActionIcon, ActionKind } from '@shared/ui/action-icon';
import { Alert } from '@shared/ui/alert';
import { ConfirmService } from '@shared/ui/confirm.service';
import { DeleteActionContent } from '@shared/ui/delete-action-content';
import { EmptyState } from '@shared/ui/empty-state';
import { Icon } from '@shared/ui/icon';
import { ReasonDialog } from '@shared/ui/reason-dialog';
import { BoqPanel } from '../../components/boq/boq-panel';
import { PageTabs } from '../../components/common/page-tabs';
import { ProgressAxis } from '../../components/common/progress-axis';
import { ProjectChain } from '../../components/common/project-chain';
import { SupervisionActivity } from '../../components/common/supervision-activity';
import { SupervisionAttachments } from '../../components/common/supervision-attachments';
import { SupervisionChip } from '../../components/common/supervision-chip';
import { ContractsList } from '../../components/contracts/contracts-list';
import { DocumentsList } from '../../components/documents/documents-list';
import { FindingsList } from '../../components/findings/findings-list';
import { GuaranteesList } from '../../components/guarantees/guarantees-list';
import { SupervisionProjectFormDialog } from '../../components/projects/project-form-dialog';
import { StudyPackagePanel } from '../../components/projects/study-package-panel';
import { TendersList } from '../../components/tenders/tenders-list';
import { VisitsList } from '../../components/visits/visits-list';
import { SupervisionAccess } from '../../data-access/supervision-access';
import { SupervisionProjectsService } from '../../data-access/supervision-projects.service';
import {
  ProjectStatus,
  SupervisionOwner,
  SupervisionProject,
} from '../../data-access/supervision.models';
import { contractsAr, guaranteesAr, tendersAr } from '../../utils/counts';
import { PageTab, activeTab } from '../../utils/page-tabs';
import { missingProgress } from '../../utils/project-progress';
import { RecordPage } from '../../utils/record-page';

interface StatusMove {
  status: number;
  label: string;
  message: string;
  /** عنوان حوار السبب وتلميحه؛ بلا reason = تأكيد فقط */
  reason?: { heading: string; hint: string };
  confirm?: string;
  icon?: ActionKind;
  quiet?: boolean;
}

/** مشروع الإشراف: بياناته وحالته، وملف دراسته، وجدول كمياته، ومرفقاته وسجله. الأزرار من can… وallowedStatuses */
@Component({
  selector: 'app-supervision-project-page',
  imports: [
    DatePipe,
    RouterLink,
    ActionIcon,
    Alert,
    DeleteActionContent,
    EmptyState,
    Icon,
    ReasonDialog,
    BoqPanel,
    ContractsList,
    TendersList,
    DocumentsList,
    FindingsList,
    VisitsList,
    GuaranteesList,
    PageTabs,
    ProgressAxis,
    ProjectChain,
    StudyPackagePanel,
    SupervisionActivity,
    SupervisionAttachments,
    SupervisionChip,
    SupervisionProjectFormDialog,
  ],
  templateUrl: './project-page.html',
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/list-tools.scss',
    '../../styles/supervision.scss',
  ],
  styles: 'app-progress-axis { margin-bottom: 20px; }',
})
export class SupervisionProjectPage {
  private service = inject(SupervisionProjectsService);
  private router = inject(Router);
  private confirm = inject(ConfirmService);
  private auth = inject(AuthService);

  can = inject(SupervisionAccess).can;
  canOpenSite = computed(() => this.auth.hasAnyPermission(SITE_PAGE_ACCESS));
  canOpenStudy = computed(() => this.auth.hasPermission(AppPermission.ViewStudyProjects));
  owner = SupervisionOwner.Project;
  contractsAr = contractsAr;
  daysAr = daysAr;
  editing = signal(false);
  /** الانتقال الذي ينتظر سببه */
  asking = signal<StatusMove | null>(null);

  page = new RecordPage<SupervisionProject>({
    fetch: (id) => this.service.get(id),
    keys: (id) => [`SupervisionProject:${id}`],
  });

  tabs = computed<PageTab[]>(() => {
    const p = this.page.record();
    if (!p) return [];
    return [
      { id: 'data', label: 'البيانات' },
      ...(p.studyProjectId && p.canViewStudyFiles ? [{ id: 'study', label: 'ملف الدراسة' }] : []),
      ...(this.can().viewBoqs ? [{ id: 'boq', label: 'جدول الكميات' }] : []),
      ...(this.can().viewTenders ? [{ id: 'tenders', label: 'التعاقد' }] : []),
      ...(this.can().viewContracts ? [{ id: 'contracts', label: 'العقود' }] : []),
      ...(this.can().viewGuarantees ? [{ id: 'guarantees', label: 'الكفالات' }] : []),
      ...(this.can().viewVisits ? [{ id: 'visits', label: 'الزيارات' }] : []),
      ...(this.can().viewAllVisits ? [{ id: 'findings', label: 'الملاحظات' }] : []),
      ...(this.can().viewDocuments ? [{ id: 'documents', label: 'الوثائق' }] : []),
      { id: 'attachments', label: 'المرفقات' },
      ...(this.can().viewLog ? [{ id: 'log', label: 'السجل' }] : []),
    ];
  });
  tab = activeTab(this.tabs);

  /** العقود تجلبها السلسلة فوق التبويبات، فلا تُطلب مرة ثانية */
  private chain = viewChild(ProjectChain);
  missingProgress = computed(() => missingProgress(this.chain()?.contracts() ?? []));

  moves = computed<StatusMove[]>(() => {
    const p = this.page.record();
    if (!p) return [];
    const all: StatusMove[] = [
      p.status === ProjectStatus.Suspended
        ? {
            status: ProjectStatus.Running,
            label: 'استئناف',
            message: 'استُؤنف المشروع',
            confirm: 'يعود المشروع جارياً. استئنافه؟',
            icon: 'reactivate',
          }
        : {
            status: ProjectStatus.Running,
            label: 'إعادة فتح',
            message: 'أُعيد فتح المشروع',
            reason: {
              heading: 'إعادة فتح المشروع',
              hint: 'يعود المشروع جارياً ويُسمح بتعديله من جديد.',
            },
            icon: 'reactivate',
          },
      {
        status: ProjectStatus.Completed,
        label: 'إكمال المشروع',
        message: 'اكتمل المشروع',
        confirm: 'يُقفل المشروع بعد إكماله، ولا يُعدّل شيء فيه ما لم يُعد فتحه بسبب. إكماله؟',
        // زره الظاهر في سطر «الخطوة التالية» متى حان، فلا يبدو هنا كأنه المطلوب الآن
        quiet: true,
      },
      {
        status: ProjectStatus.Suspended,
        label: 'تعليق',
        message: 'عُلّق المشروع',
        reason: { heading: 'تعليق المشروع', hint: '' },
        quiet: true,
      },
      {
        status: ProjectStatus.Cancelled,
        label: 'إلغاء المشروع',
        message: 'أُلغي المشروع',
        reason: {
          heading: 'إلغاء المشروع',
          hint: 'يُقفل المشروع بعد إلغائه، ولا يُعدّل شيء فيه ما لم يُعد فتحه بسبب.',
        },
        quiet: true,
      },
    ];
    return all.filter((m) => p.allowedStatuses.includes(m.status));
  });

  /** من يملك تغيير الحالة ولا يُعرض له الإكمال: لماذا */
  completionBlock = computed(() => {
    const p = this.page.record();
    if (
      !p ||
      p.status !== ProjectStatus.Running ||
      !p.allowedStatuses.length ||
      p.allowedStatuses.includes(ProjectStatus.Completed)
    )
      return '';
    const held = [
      p.openTendersCount ? `عمليات تعاقد لم تنتهِ (${tendersAr(p.openTendersCount)})` : '',
      p.openContractsCount ? `عقود لم ينتهِ أمرها (${contractsAr(p.openContractsCount)})` : '',
      p.heldGuaranteesCount ? `كفالات محجوزة (${guaranteesAr(p.heldGuaranteesCount)})` : '',
    ].filter(Boolean);
    if (held.length) return `لا يُكمل المشروع وفيه ${held.join(' و')}.`;
    return p.executedContractsCount === 0 ? 'يُكمَل المشروع بعد استلام عقد نهائياً أو فسخه.' : '';
  });

  saved(project: SupervisionProject) {
    this.editing.set(false);
    this.page.show(project);
  }

  /** من سطر «الخطوة التالية» في السلسلة */
  complete() {
    const move = this.moves().find((m) => m.status === ProjectStatus.Completed);
    if (move) void this.start(move);
  }

  async start(move: StatusMove) {
    this.page.actionError.set('');
    if (move.reason) this.asking.set(move);
    else if (await this.confirm.ask(move.confirm!, move.label, move.label, 'save')) this.move(move);
  }

  move(move: StatusMove, reason: string | null = null) {
    const p = this.page.record();
    if (!p) return;
    this.page.act(
      'status',
      this.service.changeStatus(p.id, { status: move.status, reason, rowVersion: p.rowVersion }),
      move.message,
      (project) => {
        this.asking.set(null);
        this.page.show(project);
      },
    );
  }

  async remove(p: SupervisionProject) {
    const sure = await this.confirm.ask(
      `حذف المشروع «${p.name}»؟ لا يمكن التراجع عنه.`,
      'حذف',
      'حذف المشروع',
      'delete',
    );
    if (sure)
      this.page.act(
        'delete',
        this.service.remove(p.id),
        'حُذف المشروع',
        () => this.router.navigate(['/supervision/projects']),
        'delete',
      );
  }
}
