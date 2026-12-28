import { DatePipe } from '@angular/common';
import { Component, computed, inject, input, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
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
import { SupervisionStatusKind } from '../../utils/supervision-tones';
import { StepTrack, TrackStep } from '../common/step-track';
import { SupervisionChip } from '../common/supervision-chip';

/** أثر الأرشفة والإعادة في العقد: يُؤكَّد قبل كل منهما */
const EFFECTS: Record<number, { archive: string; undo: string }> = {
  [DocumentKind.Commencement]: {
    archive: 'يصير العقد قيد التنفيذ وتبدأ مدته من تاريخ المباشرة المكتوب. أرشفة أمر المباشرة؟',
    undo: 'يعود العقد مصدَّقاً بانتظار المباشرة، وتتوقف مدته.',
  },
  [DocumentKind.EndOfWorks]: {
    archive: 'تنتهي أعمال العقد في التاريخ المكتوب، ويتوقف حساب مدته. أرشفة كتاب الانتهاء؟',
    undo: 'يعود العقد قيد التنفيذ، ويُستأنف حساب مدته.',
  },
};

/**
 * رأس الوثيقة، واحد لكل الأنواع: النوع والرقم والحالة، ودورتها (مسودة، صورة موقّعة، أرشفة)، وتنبيهاتها، والأرشفة
 * والإعادة إلى مسودة بسبب ما يمنعهما. أزرار النوع نفسه (تعديل، نتائج، طباعة…) تُمرَّر داخله.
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

  doc = input.required<SupervisionDocument>();
  /** اسم القسم فوق العنوان (الوثائق، الزيارات، حصر الكميات…) */
  section = input('الوثائق');
  /** حالة أدق من حالة الوثيقة (الزيارة: مخططة، تنتظر النتائج…) */
  chip = input<{ kind: SupervisionStatusKind; status: number; name: string } | null>(null);
  shownChip = computed(() => {
    const { status, statusName } = this.doc();
    return this.chip() ?? ({ kind: 'document', status, name: statusName } as const);
  });
  /** بعد الأرشفة أو الإعادة: الصفحة تعيد تحميل السجل (الرد رأس الوثيقة وحده) */
  changed = output<void>();

  can = inject(SupervisionAccess).can;
  draft = DocumentStatus.Draft;
  archived = DocumentStatus.Archived;
  contractLabel = contractLabel;
  busy = signal(false);
  error = signal('');
  returning = signal(false);
  undoHint = computed(() => EFFECTS[this.doc().kind]?.undo ?? '');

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
    const archived = d.status === DocumentStatus.Archived;
    const list = [
      { label: first, done: visit || this.leftDraft(d) },
      ...(visit ? [{ label: 'النتائج', done: d.resultsEntered }] : []),
      ...(d.isElectronic ? [{ label: 'التواقيع', done: false }] : []),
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
    const effect = EFFECTS[d.kind]?.archive;
    if (effect && !(await this.confirm.ask(effect, 'أرشفة', 'أرشفة الوثيقة', 'save'))) return;
    if (this.busy()) return;
    trackRequest(this.service.archive(d.id, d.rowVersion), this.busy, this.error, () => {
      this.toast.success('أُرشفت الوثيقة', 'save');
      this.changed.emit();
    });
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
        this.toast.success('عادت الوثيقة مسودة', 'save');
        this.changed.emit();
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
