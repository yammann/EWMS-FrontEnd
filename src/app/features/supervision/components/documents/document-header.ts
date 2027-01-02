import { DatePipe } from '@angular/common';
import { Component, computed, inject, input, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SigningQueueService } from '@core/services/signing-queue.service';
import { ActionButton } from '@shared/ui/action-button';
import { Alert } from '@shared/ui/alert';
import { ConfirmService } from '@shared/ui/confirm.service';
import { Icon } from '@shared/ui/icon';
import { ReasonDialog } from '@shared/ui/reason-dialog';
import { ToastService } from '@shared/ui/toast.service';
import { trackRequest } from '@shared/ui/track-request';
import { SupervisionAccess } from '../../data-access/supervision-access';
import { SupervisionDocumentsService } from '../../data-access/supervision-documents.service';
import {
  DocumentKind,
  DocumentStatus,
  SupervisionDocument,
} from '../../data-access/supervision.models';
import { contractLabel } from '../../utils/contract-picker';
import { DOCUMENT_EFFECTS, DocumentEffect } from '../../utils/document-effects';
import { SupervisionStatusKind } from '../../utils/supervision-tones';
import { StepTrack, TrackStep } from '../common/step-track';
import { SupervisionChip } from '../common/supervision-chip';
import { SupervisionActivity } from '../common/supervision-activity';
import { SignaturesPanel } from '../signing/signatures-panel';

const SUBMIT = 'تُرسل إلى موقّعيها بالترتيب، ولا تُعدَّل أثناء ذلك إلا بسحبها.';

/**
 * رأس الوثيقة، واحد لكل الأنواع: النوع والرقم والحالة، ودورتها (مسودة، تواقيع أو صورة موقّعة، أرشفة)، وتنبيهاتها،
 * والإرسال للتوقيع والأرشفة والإعادة إلى مسودة بسبب ما يمنعها، والتواقيع وقراري فيها. أزرار النوع نفسه (تعديل، نتائج،
 * طباعة…) تُمرَّر داخله.
 */
@Component({
  selector: 'app-document-header',
  imports: [
    DatePipe,
    RouterLink,
    ActionButton,
    Alert,
    Icon,
    ReasonDialog,
    SignaturesPanel,
    SupervisionActivity,
    StepTrack,
    SupervisionChip,
  ],
  templateUrl: './document-header.html',
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/list-tools.scss',
    '../../styles/supervision.scss',
  ],
  styles: [
    `
    :host { display: grid; gap: 20px; }
    .cycle { display: grid; gap: 16px; }
    .blocked { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 14px; margin: 0; color: var(--ink-600); }
  `,
  ],
})
export class DocumentHeader {
  private service = inject(SupervisionDocumentsService);
  private confirm = inject(ConfirmService);
  private toast = inject(ToastService);
  private queue = inject(SigningQueueService);

  doc = input.required<SupervisionDocument>();
  /** اسم القسم فوق العنوان (الوثائق، الزيارات، حصر الكميات…) */
  section = input('الوثائق');
  /** حالة أدق من حالة الوثيقة (الزيارة: مخططة، تنتظر النتائج…) */
  chip = input<{ kind: SupervisionStatusKind; status: number; name: string } | null>(null);
  /** أثر أرشفتها حين لا يكفيه نوعها (محضر استلام: من قرار لجنته، ومحضر فض: من مرحلته ومسار عمليته) */
  effect = input<DocumentEffect | null>(null);
  private shownEffect = computed(() => this.effect() ?? DOCUMENT_EFFECTS[this.doc().kind]);
  shownChip = computed(() => {
    const { status, statusName } = this.doc();
    return this.chip() ?? ({ kind: 'document', status, name: statusName } as const);
  });
  /** بعد الأرشفة أو الإعادة: الصفحة تعيد تحميل السجل (الرد رأس الوثيقة وحده) */
  changed = output<void>();

  can = inject(SupervisionAccess).can;
  readonly statusOf = DocumentStatus;
  contractLabel = contractLabel;
  busy = signal(false);
  error = signal('');
  returning = signal(false);
  /** أُرسلت للتوقيع ولم تُؤرشف: الإعادة إلى مسودة سحبٌ يمحو ما وُقّع */
  signing = computed(() => this.doc().status === DocumentStatus.PendingSignatures);
  allSigned = computed(() => {
    const { signaturesCount, signedCount } = this.doc();
    return signaturesCount > 0 && signedCount === signaturesCount;
  });
  /** لم تُؤرشف مع آخر توقيع (رُفعت صورتها بعده)، ولا زر أرشفة لمن يقرأها */
  awaitsArchivist = computed(() => {
    const { canArchive, archiveBlockedReason } = this.doc();
    return this.signing() && this.allSigned() && !canArchive && !archiveBlockedReason;
  });
  /** ما يمنع الإرسال ملاحظات العقد المفتوحة: رابط إليها لمن يراها كلها */
  findingsBlock = computed(
    () =>
      !!this.doc().submitBlockedReason?.includes('ملاحظات مفتوحة') &&
      this.can().viewContracts &&
      this.can().viewAllVisits,
  );
  undoHint = computed(() => {
    if (!this.signing()) return this.shownEffect()?.undo ?? '';
    return this.doc().signedCount
      ? 'تُمحى التواقيع التي تمّت عليها، ويبدأ توقيعها من جديد بعد إرسالها.'
      : 'لا تبقى عند موقّعيها، وتُرسل من جديد بعد تعديلها.';
  });

  /** ما أُنجز من دورتها؛ أول ما لم يُنجز هو الجاري */
  steps = computed<TrackStep[]>(() => {
    const d = this.doc();
    const visit = d.kind === DocumentKind.Visit;
    const first = visit ? 'تسجيل الزيارة' : 'مسودة';
    if (d.status === DocumentStatus.Cancelled)
      return [
        { label: first, state: 'done' },
        { label: d.statusName, state: 'stopped' },
      ];
    if (d.status === DocumentStatus.Rejected)
      return [
        { label: first, state: 'done' },
        { label: 'التواقيع', state: 'stopped' },
        { label: 'أرشفة', state: 'next' },
      ];
    const archived = d.status === DocumentStatus.Archived;
    const list = [
      { label: first, done: visit || this.leftDraft(d) },
      ...(visit ? [{ label: 'النتائج', done: d.resultsEntered }] : []),
      ...(d.isElectronic ? [{ label: 'التواقيع', done: this.allSigned() }] : []),
      ...(d.needsScan ? [{ label: 'صورة موقّعة', done: d.hasSignedScan }] : []),
      { label: 'أرشفة', done: false },
    ].map((step) => ({ ...step, done: step.done || archived }));
    const current = list.findIndex((step) => !step.done);
    return list.map(({ label, done }, i) => ({
      label,
      state: done ? 'done' : i === current ? 'current' : 'next',
    }));
  });

  async archive() {
    const d = this.doc();
    const effect = this.shownEffect()?.archive;
    const question = `${effect} أرشفة الوثيقة؟`;
    if (effect && !(await this.confirm.ask(question, 'أرشفة', 'أرشفة الوثيقة', 'save'))) return;
    if (this.busy()) return;
    trackRequest(this.service.archive(d.id, d.rowVersion), this.busy, this.error, () =>
      this.done('أُرشفت الوثيقة'),
    );
  }

  async submit() {
    const d = this.doc();
    const effect = this.shownEffect()?.archive;
    const question = `${SUBMIT}${effect ? ` وحين تكتمل تواقيعها تُؤرشف. ${effect}` : ''} إرسال الوثيقة للتوقيع؟`;
    if (!(await this.confirm.ask(question, 'إرسال', 'إرسال للتوقيع', 'send')) || this.busy())
      return;
    trackRequest(this.service.submit(d.id, d.rowVersion), this.busy, this.error, () =>
      this.done('أُرسلت الوثيقة للتوقيع'),
    );
  }

  /** بعد قراري: قد تكون الوثيقة اكتملت وأُرشفت، أو انتقلت إلى الخطوة التالية */
  decided() {
    this.done('حُفظ قرارك');
  }

  private done(message: string) {
    this.toast.success(message, 'save');
    this.queue.refresh();
    this.changed.emit();
  }

  returnToDraft(reason: string) {
    if (this.busy()) return;
    const { id, rowVersion } = this.doc();
    trackRequest(
      this.service.returnToDraft(id, { reason, rowVersion }),
      this.busy,
      this.error,
      () => {
        this.returning.set(false);
        this.done('عادت الوثيقة مسودة');
      },
    );
  }

  /** بدأ ما بعد المسودة: أُرسلت للتوقيع، أو رُفعت صورتها، أو لا صورة تلزمها */
  private leftDraft(d: SupervisionDocument) {
    return d.isElectronic ? d.status !== DocumentStatus.Draft : d.hasSignedScan || !d.needsScan;
  }

  askReturn() {
    this.error.set('');
    this.returning.set(true);
  }
}
