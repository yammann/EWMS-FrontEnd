import { DatePipe } from '@angular/common';
import {
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { liveReload } from '@core/services/live-reload';
import { Alert } from '@shared/ui/alert';
import { EmptyState } from '@shared/ui/empty-state';
import { Icon } from '@shared/ui/icon';
import { latestRequest } from '@shared/ui/track-request';
import { SupervisionAcceptancesService } from '../../data-access/supervision-acceptances.service';
import { SupervisionAccess } from '../../data-access/supervision-access';
import {
  DocumentKind,
  DocumentStatus,
  SupervisionAcceptanceProgress,
  SupervisionContract,
  SupervisionDocument,
} from '../../data-access/supervision.models';
import { acceptanceSteps } from '../../utils/acceptance-steps';
import { documentLink } from '../../utils/document-kinds';
import { SupervisionChip } from '../common/supervision-chip';
import { DocumentFormDialog } from '../documents/document-form-dialog';
import { MaterialFormDialog } from '../materials/material-form-dialog';
import { QuantityFormDialog } from '../quantities/quantity-form-dialog';
import { AcceptanceFormDialog } from './acceptance-form-dialog';
import { HandoverFormDialog } from './handover-form-dialog';
import { PenaltyFormDialog } from './penalty-form-dialog';
import { PriceMatchFormDialog } from './price-match-form-dialog';

/** خطوات نموذجها نموذج الوثيقة العام، ويلزمه مشروع العقد */
const DOCUMENT_FORMS: readonly number[] = [
  DocumentKind.EndOfWorks,
  DocumentKind.ProvisionalCommittee,
  DocumentKind.FinalCommittee,
];

/** خطوات لها نافذتها، ويكفيها العقد كما في الرد */
const DIALOGS: readonly number[] = [
  DocumentKind.QuantitySurvey,
  DocumentKind.PriceMatch,
  DocumentKind.MaterialMatch,
  DocumentKind.Penalty,
  DocumentKind.ProvisionalAcceptance,
  DocumentKind.FinalAcceptance,
  DocumentKind.InvestmentHandover,
];

/** خطوات نموذجها صفحة كاملة: تُفتح لهذا العقد (?contract=) */
const FORM_PAGES: Record<number, string> = {
  [DocumentKind.QualityReport]: '/supervision/quality-reports/new',
  [DocumentKind.Evaluation]: '/supervision/evaluations/new',
};

/**
 * خطوات استلام العقد من كتاب انتهاء الأعمال إلى تقييم المقاول: وثيقة كل خطوة وحالها، أو زر إضافتها، أو ما يمنعها.
 * في تبويب «الاستلام» من صفحة العقد، ووحدها في صفحة خفيفة لمن له وثيقة منها ولا يرى العقود.
 */
@Component({
  selector: 'app-acceptance-steps',
  imports: [
    DatePipe,
    RouterLink,
    Alert,
    EmptyState,
    Icon,
    DocumentFormDialog,
    MaterialFormDialog,
    AcceptanceFormDialog,
    HandoverFormDialog,
    PenaltyFormDialog,
    PriceMatchFormDialog,
    QuantityFormDialog,
    SupervisionChip,
  ],
  templateUrl: './acceptance-steps.html',
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/list-tools.scss',
    '../../styles/supervision.scss',
    '../../styles/step-list.scss',
  ],
  styles: [
    `
    :host { display: grid; gap: 20px; }
    .steps { gap: 0; }
    .steps > li { align-items: center; padding: 12px 0; border-top: 1px solid var(--separator); }
    .steps > li:first-child { border-top: 0; }
    .body { grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 8px 16px; }
    .what { display: grid; gap: 2px; min-width: 0; }
    .name { display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px 10px; }
    .side { display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 8px 12px; }
    .waiting .name { color: var(--ink-600); }
    @media (max-width: 620px) { .body { grid-template-columns: minmax(0, 1fr); } .side { justify-content: flex-start; } }
  `,
  ],
})
export class AcceptanceSteps {
  private service = inject(SupervisionAcceptancesService);
  private router = inject(Router);
  private latest = latestRequest();

  contractId = input.required<number>();
  /** العقد كاملاً في صفحته؛ null = المستخدم لا يرى العقود */
  contract = input<SupervisionContract | null>(null);
  /** للصفحة الخفيفة: عنوانها من العقد الذي في الرد */
  loaded = output<SupervisionAcceptanceProgress>();

  can = inject(SupervisionAccess).can;
  readonly signing = DocumentStatus.PendingSignatures;
  readonly kinds = DocumentKind;
  link = documentLink;
  progress = signal<SupervisionAcceptanceProgress | null>(null);
  loading = signal(false);
  error = signal('');
  /** نوع الوثيقة التي تُضاف الآن؛ صفر = لا نموذج مفتوح */
  adding = signal(0);
  steps = computed(() => {
    const progress = this.progress();
    return progress ? acceptanceSteps(progress) : [];
  });
  doneCount = computed(() => this.steps().filter((s) => s.state === 'done').length);

  constructor() {
    effect(() => {
      this.contractId();
      untracked(() => {
        this.progress.set(null);
        this.load();
      });
    });
    liveReload('supervision', () => this.load(), {
      keys: () => [`SupervisionContract:${this.contractId()}`],
    });
  }

  load() {
    this.latest(this.service.progress(this.contractId()), this.loading, this.error, (progress) => {
      this.progress.set(progress);
      this.loaded.emit(progress);
    });
  }

  isDocumentForm = (kind: number) => DOCUMENT_FORMS.includes(kind);
  /** صفحة إضافة النوع لمن يملك صلاحيته؛ null = لا صفحة له */
  formPage = (kind: number) => FORM_PAGES[kind] ?? null;
  /** تُضاف في نافذة هنا */
  hasForm = (kind: number) =>
    DIALOGS.includes(kind) || (this.isDocumentForm(kind) && !!this.contract());

  added(doc: SupervisionDocument) {
    this.adding.set(0);
    this.router.navigate(documentLink(doc));
  }
}
