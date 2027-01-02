import {
  Component,
  ElementRef,
  OnInit,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { orEmpty } from '@core/http/or-empty';
import { localDateInput, localDateTimeInput } from '@core/utils/format';
import { Alert } from '@shared/ui/alert';
import { DateInput } from '@shared/ui/date-input';
import { FormActions } from '@shared/ui/form-actions';
import { Modal } from '@shared/ui/modal';
import { SearchSelect, SelectOption } from '@shared/ui/search-select';
import { ToastService } from '@shared/ui/toast.service';
import { trackRequest } from '@shared/ui/track-request';
import { SupervisionAccess } from '../../data-access/supervision-access';
import { SupervisionLookupsService } from '../../data-access/supervision-lookups.service';
import { SupervisionTenderSessionsService } from '../../data-access/supervision-tenders.service';
import {
  CommitteeRole,
  DocumentKind,
  SupervisionEmployee,
  SupervisionTender,
  SupervisionTenderSession,
  TenderPhase,
} from '../../data-access/supervision.models';
import { documentPickSearch } from '../../utils/document-pick';
import { MAX_MEMBERS, PersonForm, memberForm, membersValue } from '../../utils/people-form';
import { formReady } from '../../utils/reveal-invalid';
import { AmountPipe } from '../../utils/supervision-format';
import { PHASE_NAMES, finalist } from '../../utils/tender-steps';
import { PeopleFields } from '../documents/people-fields';

/** في قائمة الموصى به: لم تُحدَّد بعد، أو إعلان الفشل (كلاهما بلا عرض عند الخادم، والملخص يفرّق بينهما) */
const UNDECIDED = 0;
const FAILURE = -1;

/**
 * محضر جلسة فض: وقتها ومكانها، وإقرارات اللجنة، والمتممون فيها، وفي المالية توصية اللجنة. لجنتها من قرار تشكيلها، وهم من
 * يوقّعه. نتائج العروض تُؤخذ من تقييمها ولا تُكتب هنا.
 */
@Component({
  selector: 'app-session-form-dialog',
  imports: [
    ReactiveFormsModule,
    Alert,
    DateInput,
    FormActions,
    Modal,
    SearchSelect,
    SelectOption,
    AmountPipe,
    PeopleFields,
  ],
  templateUrl: './session-form-dialog.html',
  styleUrls: [
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/form-sections.scss',
    '../../styles/pill-choices.scss',
  ],
})
export class SessionFormDialog implements OnInit {
  private service = inject(SupervisionTenderSessionsService);
  private lookups = inject(SupervisionLookupsService);
  private toast = inject(ToastService);
  private host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** عند الإضافة: العملية، ومرحلتها الجارية canAddSession */
  tender = input<SupervisionTender | null>(null);
  /** عند التعديل */
  session = input<SupervisionTenderSession | null>(null);
  saved = output<SupervisionTenderSession>();
  closed = output<void>();
  /** لا لجنة سارية: تُشكَّل أولاً */
  committeeNeeded = output<void>();

  can = inject(SupervisionAccess).can;
  readonly maxMembers = MAX_MEMBERS;
  readonly complementary = [CommitteeRole.Complementary];
  readonly undecided = UNDECIDED;
  readonly failure = FAILURE;
  readonly questions = [
    {
      name: 'openedInOrder',
      label: 'فُضّت العروض المالية بالتسلسل وأشّر رئيس اللجنة على المفتوح منها',
    },
    { name: 'pricesVerified', label: 'تحققت اللجنة من النتائج الحسابية' },
  ] as const;
  today = localDateInput();
  now = localDateTimeInput();

  phase = computed(() => this.session()?.phase ?? this.tender()?.canAddSession ?? 0);
  phaseName = computed(() => PHASE_NAMES[this.phase()] ?? '');
  financial = computed(() => this.phase() === TenderPhase.Financial);
  private path = computed(() => this.session()?.document.tender?.path ?? this.tender()?.path ?? 0);
  private branchId = computed(
    () => this.session()?.document.branchId ?? this.tender()?.branchId ?? null,
  );
  private committeeKind = computed(() =>
    this.financial()
      ? DocumentKind.FinancialOpeningCommittee
      : DocumentKind.TechnicalOpeningCommittee,
  );
  committeeName = computed(() => (this.financial() ? 'المالية' : 'الفنية'));
  currency = computed(() => this.tender()?.currency ?? null);
  closesAt = computed(() => this.tender()?.closesAt?.slice(0, 16) ?? '');
  /** من يُوصى به: مسعَّر ما زال ينافس، والأول أولاً */
  finalists = computed(() =>
    [...(this.session()?.bids ?? this.tender()?.bids ?? [])]
      .filter((b) => b.price !== null && b.status === finalist(this.path()))
      .sort((a, b) => (a.rank ?? 0) - (b.rank ?? 0)),
  );
  employees = signal<SupervisionEmployee[]>([]);
  savedMembers = computed(
    () =>
      this.session()?.document.members.filter((m) => m.role === CommitteeRole.Complementary) ?? [],
  );
  /** لا قرار معتمداً يسري اليوم للجنة هذه المرحلة (لمن يرى الوثائق وحده) */
  noCommittee = signal(false);
  saving = signal(false);
  error = signal('');

  form = new FormGroup({
    heldAt: new FormControl('', { nonNullable: true, validators: Validators.required }),
    place: new FormControl('', { nonNullable: true }),
    documentDate: new FormControl('', { nonNullable: true, validators: Validators.required }),
    paperNumber: new FormControl('', { nonNullable: true }),
    observerName: new FormControl('', { nonNullable: true }),
    /** null = آخر قرار سارٍ يوم الجلسة */
    committeeDocumentId: new FormControl<number | null>(null),
    countMatches: new FormControl(false, { nonNullable: true }),
    noBanned: new FormControl(false, { nonNullable: true }),
    noKinship: new FormControl(false, { nonNullable: true }),
    /** null = لم تُجب اللجنة بعد: لا يمنع الإرسال */
    openedInOrder: new FormControl<boolean | null>(null),
    pricesVerified: new FormControl<boolean | null>(null),
    recommended: new FormControl(UNDECIDED, { nonNullable: true }),
    isUnanimous: new FormControl<boolean | null>(null),
    summary: new FormControl('', { nonNullable: true }),
    members: new FormArray<PersonForm>([]),
  });
  private value = toSignal(this.form.valueChanges);
  state = computed(() => {
    this.value();
    const v = this.form.getRawValue();
    return {
      failure: this.financial() && v.recommended === FAILURE,
      recommended: this.financial() && v.recommended > 0,
      unanimous: v.isUnanimous,
      openedInOrder: v.openedInOrder,
      pricesVerified: v.pricesVerified,
      declared:
        v.countMatches &&
        v.noBanned &&
        v.noKinship &&
        (!this.financial() || (v.openedInOrder !== false && v.pricesVerified !== false)),
      late: !!v.heldAt && !!v.documentDate && v.documentDate < v.heldAt.slice(0, 10),
    };
  });

  /** قرارات لجنة هذه المرحلة في الفرع */
  findCommittees = documentPickSearch(() => this.service.committees(this.tenderId()));

  constructor() {
    const { recommended, summary } = this.form.controls;
    recommended.valueChanges.subscribe((value) => {
      summary.setValidators(
        value === FAILURE ? [Validators.required, Validators.pattern(/\S/)] : null,
      );
      summary.updateValueAndValidity();
    });
  }

  ngOnInit() {
    const s = this.session();
    if (s) {
      const d = s.document;
      this.form.patchValue({
        heldAt: s.heldAt.slice(0, 16),
        place: s.place ?? '',
        documentDate: d.documentDate.slice(0, 10),
        paperNumber: d.paperNumber ?? '',
        observerName: s.observerName ?? '',
        committeeDocumentId: s.committeeDocumentId,
        countMatches: s.countMatches,
        noBanned: s.noBanned,
        noKinship: s.noKinship,
        openedInOrder: s.openedInOrder,
        pricesVerified: s.pricesVerified,
        recommended: s.recommendedBidId ?? (this.financial() && d.summary ? FAILURE : UNDECIDED),
        isUnanimous: s.isUnanimous,
        summary: d.summary ?? '',
      });
      this.savedMembers().forEach((m) => this.form.controls.members.push(memberForm(m)));
      this.form.markAsPristine();
    } else {
      this.form.controls.documentDate.reset(this.today);
      this.checkCommittee();
    }
    this.lookups
      .employees(this.can().orgWide ? this.branchId() : null)
      .pipe(orEmpty(() => undefined))
      .subscribe((list) => this.employees.set(list));
  }

  shown(name: 'heldAt' | 'documentDate' | 'summary') {
    const control = this.form.controls[name];
    return control.touched && control.invalid;
  }

  save() {
    if (this.saving() || !formReady(this.form, this.host) || this.state().late) return;
    const s = this.session();
    const v = this.form.getRawValue();
    const text = (value: string) => value.trim() || null;
    const financial = this.financial();
    const body = {
      tenderId: this.tenderId(),
      paperNumber: text(v.paperNumber),
      documentDate: v.documentDate,
      summary: text(v.summary),
      committeeDocumentId: v.committeeDocumentId,
      heldAt: v.heldAt,
      place: text(v.place),
      observerName: text(v.observerName),
      countMatches: v.countMatches,
      noBanned: v.noBanned,
      noKinship: v.noKinship,
      openedInOrder: financial ? v.openedInOrder : null,
      pricesVerified: financial ? v.pricesVerified : null,
      recommendedBidId: financial && v.recommended > 0 ? v.recommended : null,
      isUnanimous: financial && v.recommended !== UNDECIDED ? v.isUnanimous : null,
      members: membersValue(this.form.controls.members),
      rowVersion: s?.document.rowVersion ?? null,
    };
    const call = s ? this.service.update(s.document.id, body) : this.service.create(body);
    trackRequest(call, this.saving, this.error, (saved) => {
      this.toast.success(s ? 'حُفظ التعديل' : `أُضيف المحضر ${saved.document.number}`, 'save');
      this.saved.emit(saved);
    });
  }

  private checkCommittee() {
    this.service.committees(this.tenderId()).subscribe({
      // الافتراضي منها ما يسري اليوم
      next: (list) => this.noCommittee.set(!list.some((d) => d.isDefault)),
      // يقولها الخادم عند الحفظ
      error: () => undefined,
    });
  }

  private tenderId() {
    return this.session()?.document.tender?.id ?? this.tender()!.id;
  }
}
