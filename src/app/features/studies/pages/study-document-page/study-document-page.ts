import { DatePipe } from '@angular/common';
import { ManagerNamePipe } from '../../components/common/external-manager.pipe';
import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Observable } from 'rxjs';
import { money } from '@core/utils/format';
import { priorityLabel } from '../../data-access/studies.models';
import { UtcPipe } from '@shared/pipes/format.pipes';
import { Alert } from '@shared/ui/alert';
import { ConfirmService } from '@shared/ui/confirm.service';
import { ActionIcon } from '@shared/ui/action-icon';
import { DeleteActionContent } from '@shared/ui/delete-action-content';
import { StudyPageSkeleton } from '../../components/common/study-page-skeleton';
import { Icon } from '@shared/ui/icon';
import { ToastService } from '@shared/ui/toast.service';
import { latestRequest, trackRequest } from '@shared/ui/track-request';
import { AppPermission } from '@core/constants/access';
import { AuthService } from '@core/services/auth.service';
import { StudyActivity } from '../../components/common/study-activity';
import { StudyApprovalsPanel } from '../../components/common/approvals-panel';
import {
  AssignmentParent,
  StudyAssignmentFormDialog,
} from '../../components/documents/assignment-form-dialog';
import { StudyAttachments } from '../../components/common/study-attachments';
import { StudyProjectFormDialog } from '../../components/project/project-form-dialog';
import { StudyOfficialNumberDialog } from '../../components/documents/official-number-dialog';
import { StudyReasonDialog } from '../../components/common/reason-dialog';
import { StudyRequestFormDialog } from '../../components/documents/request-form-dialog';
import {
  ResponseParent,
  StudyResponseFormDialog,
} from '../../components/documents/response-form-dialog';
import { StudyResponsePlanningDialog } from '../../components/documents/response-planning-dialog';
import { StudyResponseOfficeDaysDialog } from '../../components/documents/response-office-days-dialog';
import {
  StartOrderParent,
  StudyStartOrderFormDialog,
} from '../../components/documents/start-order-form-dialog';
import { StudyChainView } from '../../components/chain/study-chain';
import { StudyDiwanFormDialog } from '../../components/diwan/diwan-form-dialog';
import { StudyStatusChip } from '../../components/common/study-status-chip';
import { StudyAccess } from '../../data-access/study-access';
import {
  StudyDocumentsService,
  responseNumberSignal,
} from '../../data-access/study-documents.service';
import { StudyChainMemory } from '../../data-access/study-chain-memory';
import {
  StudyAssignment,
  StudyDocumentKind,
  StudyRecommendation,
  StudyRequest,
  StudyResponse,
  StudyStartOrder,
} from '../../data-access/studies.models';
import { AnyStudyDocument, DOCUMENT_META, documentNumber } from '../../utils/document-meta';
import { responseMoney, syrianEquivalent } from '../../utils/response-pricing';
import { RouteDoc, routeNote } from '../../utils/route-note';
import { ActionButton } from '@shared/ui/action-button';
import { liveReload } from '@core/services/live-reload';

/** اسم كيان كل نوع مستند في الخادم — مفتاحه في البث اللحظي «Type:Id» (المستندات التالية في السلسلة تحمله سلفاً لها) */
const DOCUMENT_ENTITY: Record<StudyDocumentKind, string> = {
  requests: 'StudyRequest',
  assignments: 'StudyAssignment',
  responses: 'StudyAssignmentResponse',
  startOrders: 'StudyStartOrder',
};

/** نافذة مفتوحة: تعديل المستند نفسه أو إصدار التالي في السلسلة */
type Dialog =
  'edit' | 'planning' | 'officeDays' | 'next' | 'cancel' | 'project' | 'officialNumber' | null;

/**
 * صفحة مستند دراسة (طلب، تكليف، رد، أمر بدء) — نوعه من بيانات المسار.
 * السلسلة في الأعلى، ثم البيانات بأقسام النموذج الورقي، ثم التواقيع بالترتيب.
 * الأزرار من أعلام الخادم (canEdit/canSubmit/canCancel/canDelete/canCreate…) — لا تُعاد حساب القواعد هنا.
 */
@Component({
  selector: 'app-study-document-page',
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
    StudyApprovalsPanel,
    StudyReasonDialog,
    StudyRequestFormDialog,
    StudyAssignmentFormDialog,
    StudyResponseFormDialog,
    StudyStartOrderFormDialog,
    StudyAttachments,
    StudyActivity,
    StudyResponsePlanningDialog,
    StudyResponseOfficeDaysDialog,
    StudyProjectFormDialog,
    StudyDiwanFormDialog,
    StudyOfficialNumberDialog,
  ],
  templateUrl: './study-document-page.html',
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/list-tools.scss',
    './study-document-page.scss',
  ],
})
export class StudyDocumentPage {
  private service = inject(StudyDocumentsService);
  private router = inject(Router);
  private toast = inject(ToastService);
  private confirm = inject(ConfirmService);
  private auth = inject(AuthService);
  private latest = latestRequest();
  private chainMemory = inject(StudyChainMemory);
  /** صلاحية عرض سجل الدراسة */
  access = inject(StudyAccess).can;

  kind = signal<StudyDocumentKind>(
    inject(ActivatedRoute).snapshot.data['kind'] as StudyDocumentKind,
  );
  meta = computed(() => DOCUMENT_META[this.kind()]);
  id = signal(0);

  doc = signal<AnyStudyDocument | null>(null);
  /** السلسلة: من المستند متى حُمِّل، وقبله آخر سلسلة عُرضت إن كانت هذه الصفحة منها (فلا تختفي أثناء الانتقال بين خطواتها) */
  chain = computed(() => {
    const d = this.doc();
    return d ? (d.chain ?? null) : this.chainMemory.chainFor(this.kind(), this.id());
  });
  loading = signal(false);
  error = signal('');
  pending = { submit: signal(false), delete: signal(false), cancel: signal(false) };
  busy = computed(() => this.pending.submit() || this.pending.delete() || this.pending.cancel());
  actionError = signal('');
  dialog = signal<Dialog>(null);

  money = money;
  priorityLabel = priorityLabel;
  responseMoney = responseMoney;
  syrianEquivalent = syrianEquivalent;
  notAvailable = StudyRecommendation.NotAvailable;

  /** رقم الرد RSP لبطاقة «إشعار الرد» في السلسلة */
  private chainResponseNumber = responseNumberSignal(() =>
    this.kind() === 'responses' ? null : this.doc()?.chain,
  );
  responseNumber = computed(() =>
    this.kind() === 'responses'
      ? (this.response()?.responseNumber ?? null)
      : this.chainResponseNumber(),
  );
  number = computed(() => {
    const d = this.doc();
    return d ? documentNumber(this.kind(), d) : '';
  });
  request = computed(() =>
    this.kind() === 'requests' ? (this.doc() as StudyRequest | null) : null,
  );
  assignment = computed(() =>
    this.kind() === 'assignments' ? (this.doc() as StudyAssignment | null) : null,
  );
  response = computed(() =>
    this.kind() === 'responses' ? (this.doc() as StudyResponse | null) : null,
  );
  startOrder = computed(() =>
    this.kind() === 'startOrders' ? (this.doc() as StudyStartOrder | null) : null,
  );
  /** أمر بدء يمكن إرساله واسم مشروعه فارغ (مسودة أقدم من 2026-12-20 أو حُفظت بدونه) */
  projectNameMissing = computed(() => {
    const o = this.startOrder();
    return !!o?.canSubmit && !o.projectName?.trim();
  });
  /** لا إرسال للاعتماد وجزء القسم المتابع من إشعار الرد ناقص، أو أمر البدء بلا اسم مشروع (الخادم يرفضهما أيضاً) */
  submitBlocked = computed(
    () => !!this.response()?.followingPartMissing?.length || this.projectNameMissing(),
  );
  /** مشروع أمر البدء بعد إنشائه (تلقائياً عند الاعتماد أو يدوياً)، لمن يرى المشاريع */
  createdProjectId = computed(() =>
    this.access().viewProjects ? (this.startOrder()?.chain?.projectId ?? null) : null,
  );

  /** الطلب الجذر للدراسة: سجلها واحد لكل السلسلة */
  rootRequestId = computed(() => {
    const d = this.doc();
    if (!d) return 0;
    return this.kind() === 'requests'
      ? d.id
      : (d as StudyAssignment | StudyResponse | StudyStartOrder).requestId;
  });
  /** رفع مرفقات المستند وحذفها: صلاحية تعديله، وأن لا يكون ملغى (والخادم يتحقق مجدداً) */
  canAttach = computed(() => {
    const d = this.doc();
    return !!d && d.status !== 5 && this.auth.hasPermission(this.meta().edit);
  });
  /** طباعة النموذج الورقي: PrintStudyDocuments (والخادم يفحص عرض المستند وحدّ الفرع) */
  canPrint = computed(() => this.auth.hasPermission(AppPermission.PrintStudyDocuments));
  /** يتغيّر بعد رفع مرفق أو حذفه فيُحدَّث سجل الدراسة */
  logVersion = signal(0);
  /** مفتاح إعادة تحميل السجل: كل تغيّر في المستند (توقيع، إرسال، إلغاء…) أو في مرفقاته */
  logKey = computed(() => [this.logVersion(), this.doc()]);

  /** زر الإرسال: الطلب بلا موقّعين فيُعتمد فوراً */
  submitLabel = computed(() => (this.kind() === 'requests' ? 'تسجيل نهائي' : 'إرسال للاعتماد'));

  /** أين وصل المستند وإلى أين يتجه (مسودة، بانتظار توقيع فلان، معتمد وانتقل إلى كذا) */
  route = computed(() => {
    const d = this.doc();
    return d ? routeNote(this.kind(), d as RouteDoc) : null;
  });

  /** إصدار المستند التالي في السلسلة (من علم الخادم) */
  next = computed<{ label: string } | null>(() => {
    const r = this.request(),
      a = this.assignment();
    if (r?.canCreateAssignment) return { label: 'إصدار تكليف داخلي' };
    if (this.response()?.canCreateDiwanTransaction) return { label: 'تسجيل الصادر إلى الديوان' };
    if (a?.canCreateResponse) return { label: 'كتابة إشعار الرد' };
    if (this.startOrder()?.canCreateProject && this.access().createProject)
      return { label: 'إنشاء مشروع' };
    return null;
  });

  /** مخرجات التكليف المطلوبة (المعلَّمة فقط) */
  outputs = computed(() => {
    const a = this.assignment();
    if (!a) return [];
    return [
      a.needsTechnicalEvaluation && 'التقييم الفني الأولي وقابلية التنفيذ',
      a.needsResourceEstimate && 'تقدير الموارد والكوادر الهندسية والمدة',
      a.needsPreliminaryBudget && 'الميزانية التقديرية المبدئية للمشروع',
      a.needsFinalRecommendation && 'التوصية الفنية النهائية للقسم',
    ].filter(Boolean) as string[];
  });

  // ─────────── آباء النماذج: من المستند الحالي (للتعديل) أو له (لإصدار التالي) ───────────
  assignmentParent = computed<AssignmentParent | null>(() => {
    const r = this.request(),
      a = this.assignment();
    if (r)
      return {
        requestId: r.id,
        requestNumber: r.requestNumber,
        mainBeneficiary: r.mainBeneficiary,
        branchId: r.branchId,
        adminArchiveNumber: r.adminArchiveNumber,
        track: r.track,
      };
    if (a)
      return {
        requestId: a.requestId,
        requestNumber: a.requestNumber,
        mainBeneficiary: a.mainBeneficiary,
        branchId: a.branchId,
        adminArchiveNumber: null,
        track: a.chain?.track,
      };
    return null;
  });
  responseParent = computed<ResponseParent | null>(() => {
    const a = this.assignment(),
      s = this.response();
    if (a)
      return {
        assignmentId: a.id,
        assignmentNumber: a.assignmentNumber,
        followingDepartmentName: a.followingDepartmentName,
        branchId: a.branchId,
      };
    if (s)
      return {
        assignmentId: s.assignmentId,
        assignmentNumber: s.assignmentNumber,
        followingDepartmentName: s.followingDepartmentName,
        branchId: s.branchId,
      };
    return null;
  });
  startOrderParent = computed<StartOrderParent | null>(() => {
    const o = this.startOrder();
    // أمر البدء يُنشأ من صفحة معاملة الديوان؛ هنا تعديله فقط
    // الفرع الجغرافي: القسم المختص مثبّت على قسم التكليف المتابع (التنسيق والارتباط)، وهو القسم المختص المحفوظ
    return o
      ? {
          branchId: o.branchId,
          proposedManagerUserId: null,
          diwanNumber: o.diwanTransactionNumber ?? undefined,
          track: o.chain?.track,
          followingDepartmentId: o.competentDepartmentId,
        }
      : null;
  });

  constructor() {
    // التحديث اللحظي: أي حفظ من أي مستخدم في هذه المجالات يعيد تحميل الصفحة
    liveReload('studies', () => this.load(), {
      keys: () => [`${DOCUMENT_ENTITY[this.kind()]}:${this.id()}`],
    });
    inject(ActivatedRoute)
      .paramMap.pipe(takeUntilDestroyed())
      .subscribe((p) => {
        this.id.set(Number(p.get('id')));
        this.doc.set(null);
        this.dialog.set(null);
        this.load();
      });
  }

  load() {
    this.latest(
      this.service.get(this.kind(), this.id()) as Observable<AnyStudyDocument>,
      this.loading,
      this.error,
      (d) => {
        this.doc.set(d);
        this.announceProject();
      },
    );
  }

  async submit() {
    const kind = this.kind();
    const id = this.id();
    const action = kind === 'requests' ? 'save' : 'send';
    const message =
      kind === 'requests'
        ? `تسجيل الطلب نهائياً؟ يصبح معتمداً ولا يُعدَّل بعدها، ويمكن إصدار التكليف له${this.request()?.track === 2 ? ' (قسمه المتابع التنسيق والارتباط)' : ''}.`
        : 'إرسال المستند للاعتماد؟ لا يُعدَّل أثناء التوقيع، ويُعاد إليك إن رُفض.';
    if (
      !(await this.confirm.ask(message, this.submitLabel(), undefined, action)) ||
      this.kind() !== kind ||
      this.id() !== id
    )
      return;
    this.run('submit', this.service.submit(kind, id) as Observable<AnyStudyDocument>, (d) => {
      this.doc.set(d);
      this.toast.success(
        kind === 'requests'
          ? 'سُجّل الطلب نهائياً — الخطوة التالية: إصدار التكليف الداخلي'
          : 'أُرسل المستند للاعتماد — انظر «أين وصل» أعلى الصفحة',
        action,
      );
    });
  }

  cancelDocument(reason: string) {
    this.run(
      'cancel',
      this.service.cancel(this.kind(), this.id(), reason) as Observable<AnyStudyDocument>,
      (d) => {
        this.doc.set(d);
        this.dialog.set(null);
        this.toast.success('أُلغي المستند — يبقى في الأرشيف');
      },
    );
  }

  async remove() {
    const kind = this.kind();
    const id = this.id();
    if (
      !(await this.confirm.ask(
        `حذف المسودة «${this.number()}»؟ لا يمكن التراجع.`,
        'حذف',
        undefined,
        'delete',
      )) ||
      this.kind() !== kind ||
      this.id() !== id
    )
      return;
    this.run('delete', this.service.remove(kind, id), () => {
      this.toast.success('حُذفت المسودة', 'delete');
      this.router.navigate(['/studies/documents'], {
        queryParams: { type: kind === 'requests' ? null : kind },
      });
    });
  }

  officialNumberSet(d: StudyRequest) {
    this.dialog.set(null);
    this.doc.set(d);
    this.toast.success('سُجّل الرقم الرسمي للطلب', 'save');
  }

  /** حُفظ المستند نفسه بعد التعديل */
  edited(d: AnyStudyDocument) {
    this.dialog.set(null);
    this.doc.set(d);
    this.toast.success('تم الحفظ', 'save');
  }

  /** أُنشئ المشروع من أمر البدء: إلى صفحته */
  projectCreated(id: number) {
    this.dialog.set(null);
    this.toast.success('أُنشئ المشروع بمراحل مستنداته — أضف مراحل العمل من صفحة المشروع');
    this.router.navigate(['/studies/projects', id]);
  }

  /** سُجّل الصادر فأُنشئت معاملة الديوان: إلى صفحتها */
  diwanCreated(id: number) {
    this.dialog.set(null);
    this.toast.success('أُنشئت معاملة الديوان — سجّل الرد المركزي حين يرد وأرفق كتابه');
    this.router.navigate(['/studies/diwan', id]);
  }

  /** أُنشئ المستند التالي: إلى صفحته */
  created(segment: string, id: number) {
    this.dialog.set(null);
    this.toast.success('أُنشئ المستند مسودةً — راجعه ثم أرسله للاعتماد');
    this.router.navigate(['/studies', segment, id]);
  }

  /** تغيّر سطر توقيع: يُعاد تحميل المستند (قد تتغيّر حالته وأعلامه)؛ واعتماد أمر البدء يُنشئ مشروعه في الخادم */
  decided() {
    this.toast.success('حُفظ القرار');
    this.expectsProject = !!this.startOrder() && !this.startOrder()?.chain?.projectId;
    this.load();
  }

  /** بعد التوقيع على أمر بدء بلا مشروع: أول تحميل (من القرار أو من التحديث اللحظي) يعلن المشروع الذي أُنشئ */
  private expectsProject = false;
  private announceProject() {
    const c = this.startOrder()?.chain;
    if (this.expectsProject && c?.projectId)
      this.toast.success(`اعتُمد أمر البدء وأُنشئ المشروع ${c.projectCode ?? ''}`.trim());
    this.expectsProject = false;
  }

  private run<T>(action: keyof typeof this.pending, call: Observable<T>, done: (value: T) => void) {
    if (!this.busy()) trackRequest(call, this.pending[action], this.actionError, done);
  }
}
