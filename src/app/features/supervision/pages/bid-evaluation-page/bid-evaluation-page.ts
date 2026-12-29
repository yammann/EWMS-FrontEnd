import { Component, ElementRef, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  FormArray,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  ValidatorFn,
  Validators,
} from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { maxDecimals } from '@core/utils/validators';
import { ActionButton } from '@shared/ui/action-button';
import { Alert } from '@shared/ui/alert';
import { EmptyState } from '@shared/ui/empty-state';
import { PageForm } from '@shared/ui/page-form';
import { PageHeader } from '@shared/ui/page-header';
import { ToastService } from '@shared/ui/toast.service';
import { trackRequest } from '@shared/ui/track-request';
import { ChecklistFields } from '../../components/common/checklist-fields';
import { SupervisionBidsService } from '../../data-access/supervision-tenders.service';
import { SupervisionBidScore, TenderPhase } from '../../data-access/supervision.models';
import { BidRecord, bidRecords } from '../../utils/bid-record';
import { checklistForm, checklistValue } from '../../utils/checklist-form';
import { formReady } from '../../utils/reveal-invalid';
import { AmountPipe } from '../../utils/supervision-format';

/** تُقيَّم المعايير كلها، ما لم تستبعد اللجنة العرض بسبب */
const scored: ValidatorFn = (control) =>
  control.root.get('excluded')?.value ? null : Validators.required(control);

const scoreForm = (s: SupervisionBidScore) =>
  new FormGroup({
    criterionId: new FormControl(s.criterionId, { nonNullable: true }),
    score: new FormControl(s.score, [
      scored,
      Validators.min(0),
      Validators.max(s.maxScore),
      maxDecimals(2),
    ]),
    note: new FormControl(s.note ?? '', { nonNullable: true }),
  });

/**
 * تقييم مغلف عرض: علامة كل معيار، ومع الوثائق بطاقة متطلبات المقاول. المستخدم يكتب العلامات، والخادم يقرر النتيجة.
 * المغلف الذي يُقيَّم هو مغلف مرحلة العملية الآن.
 */
@Component({
  selector: 'app-bid-evaluation-page',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    ActionButton,
    Alert,
    EmptyState,
    PageForm,
    PageHeader,
    ChecklistFields,
    AmountPipe,
  ],
  templateUrl: './bid-evaluation-page.html',
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/form-sections.scss',
    '../../styles/supervision.scss',
    '../../styles/score-bar.scss',
  ],
  styles: [
    `
    form { display: grid; gap: 20px; }
    .criterion { grid-template-columns: minmax(0, 1.2fr) 130px minmax(0, 1fr); align-items: center; }
    .name { display: grid; gap: 2px; overflow-wrap: anywhere; }
    .late { color: var(--danger-700); }
    @media (max-width: 760px) { .criterion { grid-template-columns: minmax(0, 1fr); } }
  `,
  ],
})
export class BidEvaluationPage {
  private service = inject(SupervisionBidsService);
  private router = inject(Router);
  private toast = inject(ToastService);
  private host = inject<ElementRef<HTMLElement>>(ElementRef);
  private fetch = bidRecords();

  id = Number(inject(ActivatedRoute).snapshot.paramMap.get('id')) || 0;
  record = signal<BidRecord | null>(null);
  loading = signal(false);
  loadError = signal('');
  saving = signal(false);
  error = signal('');

  documents = computed(() => !!this.record()?.bid.canEvaluateDocuments);
  private phase = computed(() =>
    this.documents() ? TenderPhase.Documents : TenderPhase.Technical,
  );
  criteria = computed(
    () => this.record()?.bid.scores.filter((s) => s.phase === this.phase()) ?? [],
  );
  checklist = computed(() => (this.documents() ? (this.record()?.bid.checklist ?? []) : []));
  pass = computed(() => {
    const tender = this.record()?.tender;
    return (this.documents() ? tender?.docsPassScore : tender?.technicalPassScore) ?? 0;
  });
  max = computed(() => this.criteria().reduce((sum, c) => sum + c.maxScore, 0));
  /** نقص التأمين الأولي يستبعد العرض من الوثائق مهما بلغت علامته */
  guaranteeShort = computed(() => {
    const r = this.record();
    if (!r || !this.documents() || r.bid.guaranteeExempt) return 0;
    return Math.max(0, r.tender.initialGuaranteeAmount - r.bid.guaranteeHeld);
  });

  form = new FormGroup({
    scores: new FormArray<ReturnType<typeof scoreForm>>([]),
    excluded: new FormControl(false, { nonNullable: true }),
    exclusionReason: new FormControl('', { nonNullable: true }),
    answers: checklistForm([]),
  });
  private value = toSignal(this.form.valueChanges);
  /** ما بلغته العلامات حتى الآن، وما ينقصها */
  progress = computed(() => {
    this.value();
    const scores = this.form.controls.scores.getRawValue().map((s) => s.score);
    const given = scores.filter((s): s is number => s !== null);
    return {
      scored: given.length,
      total: Math.round(given.reduce((sum, s) => sum + s, 0) * 100) / 100,
      failed: this.criteria().filter((c, i) => c.isMandatory && scores[i] === 0),
      excluded: this.form.controls.excluded.value,
    };
  });

  constructor() {
    this.load();
    this.form.controls.excluded.valueChanges.subscribe((excluded) => {
      const { exclusionReason, scores } = this.form.controls;
      exclusionReason.setValidators(
        excluded ? [Validators.required, Validators.pattern(/\S/)] : null,
      );
      exclusionReason.updateValueAndValidity();
      scores.controls.forEach((row) => row.controls.score.updateValueAndValidity());
    });
  }

  load() {
    trackRequest(this.fetch(this.id), this.loading, this.loadError, (record) => {
      const { bid } = record;
      if (!bid.canEvaluateDocuments && !bid.canEvaluateTechnical) {
        this.toast.info('لا يُقيَّم هذا العرض الآن.');
        this.router.navigate(['/supervision/bids', bid.id]);
        return;
      }
      this.record.set(record);
      this.fill();
    });
  }

  private fill() {
    const { bid } = this.record()!;
    const c = this.form.controls;
    this.form.setControl('scores', new FormArray(this.criteria().map(scoreForm)));
    this.form.setControl('answers', checklistForm(this.checklist()));
    // السبب المحفوظ قد يكون حساباً من العلامات. يكون قرار اللجنة حتماً حين لم تكتمل علاماته
    const byCommittee = !!bid.exclusionReason && this.criteria().some((s) => s.score === null);
    c.excluded.setValue(byCommittee);
    c.exclusionReason.setValue(byCommittee ? bid.exclusionReason! : '');
    this.form.markAsPristine();
  }

  save() {
    if (this.saving() || !formReady(this.form, this.host)) return;
    const { bid } = this.record()!;
    const v = this.form.getRawValue();
    const body = {
      scores: v.scores
        .filter((s) => s.score !== null)
        .map((s) => ({ criterionId: s.criterionId, score: s.score!, note: s.note.trim() || null })),
      exclusionReason: v.excluded ? v.exclusionReason.trim() : null,
      answers: this.checklist().length ? checklistValue(this.form.controls.answers) : null,
      rowVersion: bid.rowVersion,
    };
    const step = this.documents() ? 'Documents' : 'Technical';
    trackRequest(this.service.evaluate(bid.id, step, body), this.saving, this.error, (saved) => {
      this.form.markAsPristine();
      this.toast.success(`${saved.contractorName}: ${saved.statusName}`, 'save');
      this.router.navigate(['/supervision/tenders', saved.tenderId], {
        queryParams: { tab: 'bids' },
      });
    });
  }
}
