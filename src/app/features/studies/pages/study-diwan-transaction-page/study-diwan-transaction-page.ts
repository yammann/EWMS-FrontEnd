import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Observable, catchError, finalize, of } from 'rxjs';
import { AppPermission } from '@core/constants/access';
import { AuthService } from '@core/services/auth.service';
import { UtcPipe } from '@shared/pipes/format.pipes';
import { Alert } from '@shared/ui/alert';
import { ConfirmService } from '@shared/ui/confirm.service';
import { DeleteActionContent } from '@shared/ui/delete-action-content';
import { StudyPageSkeleton } from '../../components/common/study-page-skeleton';
import { Icon } from '@shared/ui/icon';
import { ToastService } from '@shared/ui/toast.service';
import { latestRequest, trackRequest } from '@shared/ui/track-request';
import {
  DiwanDialogMode,
  StudyDiwanActionDialog,
} from '../../components/diwan/diwan-action-dialog';
import { StudyDiwanFormDialog } from '../../components/diwan/diwan-form-dialog';
import { StudyReasonDialog } from '../../components/common/reason-dialog';
import {
  StartOrderParent,
  StudyStartOrderFormDialog,
} from '../../components/documents/start-order-form-dialog';
import { StudyActivity } from '../../components/common/study-activity';
import { StudyAttachments } from '../../components/common/study-attachments';
import { StudyChainView } from '../../components/chain/study-chain';
import { StudyStatusChip } from '../../components/common/study-status-chip';
import { StudyAccess } from '../../data-access/study-access';
import { StudyDiwanService } from '../../data-access/study-diwan.service';
import { StudyDocumentsService } from '../../data-access/study-documents.service';
import { StudyChainMemory } from '../../data-access/study-chain-memory';
import {
  StudyDiwanStage,
  StudyDiwanTransaction,
  StudyOwnerType,
  StudyPerson,
  StudyRecommendation,
  diwanReplyNumber,
} from '../../data-access/studies.models';
import { peopleText } from '../../utils/route-note';
import { liveReload } from '@core/services/live-reload';

type Dialog = 'edit' | 'return' | 'cancel' | 'startOrder' | DiwanDialogMode | null;

/** ماذا يحدث في كل مرحلة */
const STAGE_NOTES: Record<StudyDiwanStage, string> = {
  1: 'يسجّل الديوان الصادر ثم رقم الرد المركزي وتاريخه، ويرفق صورة الكتاب (أو يسجّله رداً شفهياً بتاريخه)، ثم يرسلها إلى رئيس الفرع.',
  2: 'يقرأ رئيس الفرع كتاب الرد المركزي، ثم يحيلها إلى مدير المشاريع بموافقة أو رفض، أو يعيدها إلى الديوان.',
  3: 'أعادها رئيس الفرع: يصحّح الديوان المعاملة أو مرفقاتها ثم يرسلها من جديد.',
  4: 'وافق الديوان المركزي: يصدر مدير المشاريع أمر البدء.',
  5: 'رفض الديوان المركزي الدراسة: يختار مدير المشاريع تعديلاً تخطيطياً أو فنياً للرد.',
  6: 'يعدّل مدير المشاريع جزء التخطيط من الرد ويوقّعه، ثم يوقّع رئيس الفرع، ثم تعود المعاملة إلى الديوان.',
  7: 'يعدّل القسم المتابع الرد، ثم يمر بتوقيعه وتوقيع التخطيط ثم رئيس الفرع، ثم تعود المعاملة إلى الديوان.',
  8: 'اعتُمد الرد المعدّل: يسجّل الديوان صادراً جديداً على المعاملة نفسها.',
  9: 'المعاملة ملغاة وتبقى للأرشيف.',
};

/** صفحة معاملة الديوان: كل الأزرار من أعلام الخادم (canEdit/canSubmit/canRefer…) */
@Component({
  selector: 'app-study-diwan-transaction-page',
  imports: [
    DatePipe,
    UtcPipe,
    RouterLink,
    Alert,
    DeleteActionContent,
    StudyPageSkeleton,
    Icon,
    StudyStatusChip,
    StudyChainView,
    StudyAttachments,
    StudyActivity,
    StudyDiwanFormDialog,
    StudyDiwanActionDialog,
    StudyReasonDialog,
    StudyStartOrderFormDialog,
  ],
  templateUrl: './study-diwan-transaction-page.html',
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/list-tools.scss',
    './study-diwan-transaction-page.scss',
  ],
})
export class StudyDiwanTransactionPage {
  private service = inject(StudyDiwanService);
  private documents = inject(StudyDocumentsService);
  private router = inject(Router);
  private toast = inject(ToastService);
  private confirm = inject(ConfirmService);
  private auth = inject(AuthService);
  private latest = latestRequest();
  private chainMemory = inject(StudyChainMemory);

  access = inject(StudyAccess).can;
  ownerType = 14 as StudyOwnerType;
  stage = StudyDiwanStage;
  replyNumber = diwanReplyNumber;

  id = signal(0);
  item = signal<StudyDiwanTransaction | null>(null);
  /** السلسلة: من المستند متى حُمِّل، وقبله آخر سلسلة عُرضت إن كانت هذه الصفحة منها (فلا تختفي أثناء الانتقال بين خطواتها) */
  chain = computed(() => {
    const t = this.item();
    return t ? (t.chain ?? null) : this.chainMemory.chainFor('diwan', this.id());
  });
  loading = signal(false);
  error = signal('');
  busy = signal(false);
  /** طلب الحذف وحده (busy يشمل كل العمليات): يحرّك زر الحذف المشترك */
  deleting = signal(false);
  actionError = signal('');
  dialog = signal<Dialog>(null);
  startOrderParent = signal<StartOrderParent | null>(null);
  logVersion = signal(0);
  logKey = computed(() => [this.logVersion(), this.item()]);

  canPrint = computed(() => this.auth.hasPermission(AppPermission.PrintStudyDocuments));
  /** المرفقات يعدّلها الديوان وحده، والمعاملة لديه (canEdit) */
  canAttach = computed(() => !!this.item()?.canEdit);
  note = computed(() => {
    const t = this.item();
    if (!t) return '';
    if (
      t.stage === StudyDiwanStage.CentralApproved &&
      t.recommendation === StudyRecommendation.NotAvailable
    ) {
      return 'وافق الديوان المركزي، لكن التوصية الفنية «غير متاح»: لا يصدر أمر بدء وتُغلق السلسلة.';
    }
    return STAGE_NOTES[t.stage] + this.who(t);
  });
  /** آخر سبب من رئيس الفرع (إعادة إلى الديوان) */
  returnReason = computed(() => {
    const t = this.item();
    return t?.stage === StudyDiwanStage.ReturnedToDiwan
      ? (t.approvals.find((a) => a.note)?.note ?? null)
      : null;
  });
  editLabel = computed(() =>
    this.item()?.stage === StudyDiwanStage.ReadyToResend ? 'تسجيل صادر جديد' : 'تسجيل الوارد',
  );

  constructor() {
    // التحديث اللحظي: أي حفظ من أي مستخدم في هذه المجالات يعيد تحميل الصفحة
    liveReload('studies', () => this.load(), {
      keys: () => [`StudyDiwanTransaction:${this.id()}`],
    });
    inject(ActivatedRoute)
      .paramMap.pipe(takeUntilDestroyed())
      .subscribe((p) => {
        this.id.set(Number(p.get('id')));
        this.item.set(null);
        this.dialog.set(null);
        this.load();
      });
  }

  load() {
    this.latest(this.service.get(this.id()), this.loading, this.error, (t) => this.item.set(t));
  }

  open(dialog: Dialog) {
    this.actionError.set('');
    this.dialog.set(dialog);
  }

  saved(t: StudyDiwanTransaction, message: string) {
    this.dialog.set(null);
    this.item.set(t);
    this.logVersion.update((v) => v + 1);
    this.toast.success(message, 'save');
  }

  async submit() {
    const id = this.id();
    if (
      !(await this.confirm.ask(
        'إرسال المعاملة إلى رئيس الفرع؟ لا تُعدَّل وهي لديه.',
        'إرسال',
        undefined,
        'send',
      )) ||
      this.id() !== id
    )
      return;
    this.run(this.service.submit(id), (t) => this.saved(t, 'أُرسلت المعاملة إلى رئيس الفرع'));
  }

  returnToDiwan(reason: string) {
    const t = this.item()!;
    this.run(this.service.returnToDiwan(t.id, reason, t.rowVersion), (saved) =>
      this.saved(saved, 'أُعيدت المعاملة إلى الديوان'),
    );
  }

  cancel(reason: string) {
    this.run(this.service.cancel(this.id(), reason), (t) => this.saved(t, 'أُلغيت المعاملة'));
  }

  async remove() {
    const id = this.id();
    if (
      !(await this.confirm.ask(
        `حذف المعاملة «${this.item()?.transactionNumber}»؟ لا يمكن التراجع.`,
        'حذف',
        undefined,
        'delete',
      )) ||
      this.id() !== id
    )
      return;
    this.deleting.set(true);
    this.run(this.service.remove(id).pipe(finalize(() => this.deleting.set(false))), () => {
      this.toast.success('حُذفت المعاملة', 'delete');
      this.router.navigate(['/studies/documents'], { queryParams: { type: 'diwan' } });
    });
  }

  /**
   * أمر البدء من معاملة الموافقة، ويُقترح فيه ما حدده الرد إن أمكن قراءته: منسق المشروع،
   * والمدة اللازمة (للحد الأقصى للإنهاء)، والموارد اللوجستية، وتقدير الكوادر
   */
  openStartOrder() {
    const t = this.item()!;
    const parent = {
      diwanTransactionId: t.id,
      diwanNumber: t.transactionNumber,
      branchId: t.branchId,
      mainBeneficiary: t.mainBeneficiary,
      subBeneficiary: t.subBeneficiary,
    };
    this.documents
      .get('responses', t.responseId)
      .pipe(catchError(() => of(null)))
      .subscribe((r) => {
        this.startOrderParent.set({
          ...parent,
          proposedManagerUserId: r?.proposedManagerUserId ?? null,
          proposedExternalManagerName: r?.proposedExternalManagerName ?? null,
          track: t.chain?.track ?? r?.chain?.track,
          followingDepartmentId: r?.followingDepartmentId ?? null,
          // تقدير جزء التخطيط، ثم تقدير مكتب التخطيط إن لم يُحدَّد
          requiredDays: r?.requiredDays ?? r?.planningOfficeDays ?? null,
          resources: r?.logisticItems ?? [],
          staffEstimates: r?.staffEstimates ?? [],
        });
        this.open('startOrder');
      });
  }

  startOrderCreated(id: number) {
    this.dialog.set(null);
    this.toast.success('أُنشئ أمر البدء مسودةً — راجعه ثم أرسله للاعتماد');
    this.router.navigate(['/studies/start-orders', id]);
  }

  decisionAt(value: string | null) {
    return value ?? '';
  }

  private who(t: StudyDiwanTransaction): string {
    const people: StudyPerson[] | null | undefined =
      t.stage === StudyDiwanStage.AtBranchHead ? t.nextSigners : t.nextIssuers;
    const total =
      t.stage === StudyDiwanStage.AtBranchHead ? t.nextSignersTotal : t.nextIssuersTotal;
    if (people == null) return '';
    return people.length
      ? ` الخطوة لدى: ${peopleText(people, total)}.`
      : ' لا موظف في الفرع يملك صلاحية هذه الخطوة — راجع مدير النظام.';
  }

  private run<T>(call: Observable<T>, done: (value: T) => void) {
    if (!this.busy()) trackRequest(call, this.busy, this.actionError, done);
  }
}
