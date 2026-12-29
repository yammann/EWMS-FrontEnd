import { Component, ElementRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import {
  FormControl,
  FormGroup,
  FormRecord,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { localDateInput } from '@core/utils/format';
import { ActionButton } from '@shared/ui/action-button';
import { Alert } from '@shared/ui/alert';
import { DateInput } from '@shared/ui/date-input';
import { EmptyState } from '@shared/ui/empty-state';
import { PageForm } from '@shared/ui/page-form';
import { PageHeader } from '@shared/ui/page-header';
import { SearchSelect } from '@shared/ui/search-select';
import { ToastService } from '@shared/ui/toast.service';
import { trackRequest } from '@shared/ui/track-request';
import {
  SupervisionAcceptancesService,
  SupervisionEvaluationsService,
} from '../../data-access/supervision-acceptances.service';
import { SupervisionAccess } from '../../data-access/supervision-access';
import { SupervisionLookupsService } from '../../data-access/supervision-lookups.service';
import {
  DocumentKind,
  DocumentStatus,
  SupervisionDocumentContract,
  SupervisionEvaluation,
  SupervisionEvaluationAxis,
} from '../../data-access/supervision.models';
import { ContractPicker, contractLabel } from '../../utils/contract-picker';
import { formReady } from '../../utils/reveal-invalid';
import { PercentPipe } from '../../utils/supervision-format';

/** أعلى علامة لبند (SupervisionEvaluationRules.MaxScore في الخادم) */
const MAX_SCORE = 5;

/**
 * بطاقة تقييم المقاول: جديدة (?contract=) أو تعديل مسودة أو مرفوضة. لكل بند علامة من 1 إلى 5. تُحفظ ناقصة وتُكمَل لاحقاً،
 * ولا تُرسل للتوقيع حتى تكتمل بنودها.
 */
@Component({
  selector: 'app-evaluation-form-page',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    ActionButton,
    Alert,
    DateInput,
    EmptyState,
    PageForm,
    PageHeader,
    SearchSelect,
    PercentPipe,
  ],
  templateUrl: './evaluation-form-page.html',
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/form-sections.scss',
    '../../styles/supervision.scss',
    '../../styles/pill-choices.scss',
    '../../styles/score-bar.scss',
    './evaluation-form-page.scss',
  ],
})
export class EvaluationFormPage {
  private service = inject(SupervisionEvaluationsService);
  private acceptances = inject(SupervisionAcceptancesService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private toast = inject(ToastService);
  private host = inject<ElementRef<HTMLElement>>(ElementRef);
  private can = inject(SupervisionAccess).can;

  /** 0 = بطاقة جديدة */
  id = Number(this.route.snapshot.paramMap.get('id')) || 0;
  /** العقد الذي فُتحت الصفحة منه؛ 0 = يُختار */
  fromContract = Number(this.route.snapshot.queryParamMap.get('contract')) || 0;
  record = signal<SupervisionEvaluation | null>(null);
  contract = signal<SupervisionDocumentContract | null>(null);
  axes = signal<SupervisionEvaluationAxis[]>([]);
  loading = signal(false);
  loadError = signal('');
  saving = signal(false);
  error = signal('');
  today = localDateInput();
  readonly marks = Array.from({ length: MAX_SCORE }, (_, i) => i + 1);
  recommendations = inject(SupervisionLookupsService).enum('evaluationRecommendation');
  contracts = new ContractPicker(
    () => null,
    () => DocumentKind.Evaluation,
  );
  rejected = computed(() => this.record()?.document.status === DocumentStatus.Rejected);
  subtitle = computed(() => {
    const contract = this.contract();
    if (!contract) return 'لمقاول عقد بوشرت أعماله';
    return [this.record()?.document.number, contract.contractorName, contractLabel(contract)]
      .filter(Boolean)
      .join('، ');
  });
  back = this.id
    ? ['/supervision/evaluations', this.id]
    : this.fromContract
      ? [
          '/supervision/contracts',
          this.fromContract,
          ...(this.can().viewContracts ? [] : ['acceptance']),
        ]
      : ['/supervision/acceptances'];
  backTab = this.id ? null : this.fromContract ? 'acceptance' : 'evaluations';

  form = new FormGroup({
    contractId: new FormControl(0, { nonNullable: true, validators: Validators.min(1) }),
    documentDate: new FormControl('', { nonNullable: true, validators: Validators.required }),
    paperNumber: new FormControl('', { nonNullable: true }),
    siteEngineerName: new FormControl('', { nonNullable: true }),
    supervisingEngineerName: new FormControl('', { nonNullable: true }),
    /** معرّف البند ← علامته؛ null = لم يُقيَّم بعد */
    scores: new FormRecord<FormControl<number | null>>({}),
    recommendation: new FormControl(0, { nonNullable: true, validators: Validators.min(1) }),
    summary: new FormControl('', { nonNullable: true }),
  });
  private scores = toSignal(this.form.controls.scores.valueChanges, {
    initialValue: {} as Record<string, number | null | undefined>,
  });
  criteriaCount = computed(() => this.axes().reduce((n, axis) => n + axis.criteria.length, 0));
  progress = computed(() => {
    const given = Object.values(this.scores()).filter((x) => x != null);
    const [scored, total] = [given.length, given.reduce((sum, x) => sum + x!, 0)];
    const count = this.criteriaCount();
    const complete = count > 0 && scored === count;
    return { scored, total, percent: complete ? (total * 100) / (count * MAX_SCORE) : null };
  });

  constructor() {
    const { contractId } = this.form.controls;
    contractId.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe((id) => !this.id && this.loadContract(id));
    if (this.fromContract) contractId.setValue(this.fromContract);
    this.load();
  }

  load() {
    if (!this.id) {
      trackRequest(this.service.criteria(), this.loading, this.loadError, (axes) =>
        this.showAxes(axes),
      );
      return;
    }
    trackRequest(this.service.get(this.id), this.loading, this.loadError, (record) => {
      const d = record.document;
      if (!d.canEdit) {
        this.toast.info(`البطاقة ${d.statusName}، فلا تُعدَّل.`);
        this.router.navigate(['/supervision/evaluations', this.id]);
        return;
      }
      this.record.set(record);
      this.contract.set(d.contract);
      this.showAxes(record.axes);
      this.form.patchValue({
        contractId: d.contract!.id,
        documentDate: d.documentDate.slice(0, 10),
        paperNumber: d.paperNumber ?? '',
        siteEngineerName: record.siteEngineerName ?? '',
        supervisingEngineerName: record.supervisingEngineerName ?? '',
        recommendation: record.recommendation,
        summary: d.summary ?? '',
      });
      this.form.markAsPristine();
    });
  }

  shown(name: 'contractId' | 'documentDate' | 'recommendation') {
    const control = this.form.controls[name];
    return control.touched && control.invalid;
  }

  scoredIn(axis: SupervisionEvaluationAxis) {
    const scores = this.scores();
    return axis.criteria.filter((x) => scores[x.id] != null).length;
  }

  /** إلى أول بند بلا علامة */
  nextEmpty() {
    const scores = this.scores();
    const next = this.axes()
      .flatMap((axis) => axis.criteria)
      .find((x) => scores[x.id] == null);
    const mark = this.host.nativeElement.querySelector<HTMLElement>(
      `input[name="score-${next?.id}"]`,
    );
    mark?.focus({ preventScroll: true });
    mark?.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
  }

  save() {
    if (this.saving() || !formReady(this.form, this.host)) return;
    const v = this.form.getRawValue();
    const text = (value: string) => value.trim() || null;
    const body = {
      contractId: v.contractId,
      paperNumber: text(v.paperNumber),
      documentDate: v.documentDate,
      summary: text(v.summary),
      siteEngineerName: text(v.siteEngineerName),
      supervisingEngineerName: text(v.supervisingEngineerName),
      recommendation: v.recommendation,
      scores: Object.entries(v.scores)
        .filter(([, score]) => score !== null)
        .map(([id, score]) => ({ criterionId: Number(id), score: score! })),
      rowVersion: this.record()?.document.rowVersion ?? null,
    };
    const call = this.id ? this.service.update(this.id, body) : this.service.create(body);
    trackRequest(call, this.saving, this.error, ({ document }) => {
      this.form.markAsPristine();
      this.toast.success(this.id ? 'حُفظ التعديل' : `أُضيفت البطاقة ${document.number}`, 'save');
      this.router.navigate(['/supervision/evaluations', document.id]);
    });
  }

  /** الحقول قبل العرض: كل بند له حقله حين يُرسم */
  private showAxes(axes: SupervisionEvaluationAxis[]) {
    const record = this.form.controls.scores;
    for (const { id, score } of axes.flatMap((axis) => axis.criteria))
      record.setControl(String(id), new FormControl(score), { emitEvent: false });
    record.updateValueAndValidity();
    this.axes.set(axes);
  }

  private loadContract(id: number) {
    this.contract.set(null);
    if (!id) return;
    this.acceptances.progress(id).subscribe({
      next: ({ contract }) =>
        this.form.controls.contractId.value === id && this.contract.set(contract),
      // العنوان وحده ينقص؛ والحفظ يقول ما يمنعه
      error: () => this.contract.set(null),
    });
  }
}
