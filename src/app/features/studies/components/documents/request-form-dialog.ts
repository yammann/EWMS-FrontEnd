import { Component, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, catchError, distinctUntilChanged, map, of, switchMap } from 'rxjs';
import { SITE_PICK_ACCESS } from '@core/constants/access';
import { GOVERNORATES } from '@core/constants/governorates';
import { orEmpty } from '@core/http/or-empty';
import { AuthService } from '@core/services/auth.service';
import { localDateInput } from '@core/utils/format';
import { LETTERS_AND_DIGITS_HINT, lettersAndDigits } from '@core/utils/validators';
import { Alert } from '@shared/ui/alert';
import { FormActions } from '@shared/ui/form-actions';
import { Modal } from '@shared/ui/modal';
import { trackRequest } from '@shared/ui/track-request';
import { StudyDocumentsService } from '../../data-access/study-documents.service';
import { StudyLookupsService } from '../../data-access/study-lookups.service';
import { SiteLookupService, SiteOption } from '@core/services/site-lookup.service';
import {
  StudyBranch,
  StudyDocumentStatus,
  StudyLookup,
  StudyRequest,
  StudyRequestInput,
  StudySubBeneficiary,
  URGENCIES,
  VERBAL_REQUEST_NUMBER,
  notVerbalPlaceholder,
  WORK_TYPES,
} from '../../data-access/studies.models';
import { dateOnly } from '../../utils/document-meta';
import { optional } from '../../utils/form-rows';
import { SearchSelect, SelectOption } from '@shared/ui/search-select';

import { DateInput } from '@shared/ui/date-input';
/** قيمة خيار النص القديم للجهة الفرعية (قبل جدول الجهات الفرعية) */
const LEGACY_SUB = -1;
type SubOption = Pick<StudySubBeneficiary, 'id' | 'mainBeneficiaryId' | 'name' | 'isActive'>;

/**
 * طلب تجهيز الدراسة — رقمه يُدخل يدوياً من الديوان المركزي.
 * فرع الدراسة (المركزية أو فرع جغرافي) إلزامي، ويتغير في المسودة فقط. الموقع من سجل المواقع اختياري (لمن يملك صلاحية عرض المواقع):
 * يُنسخ إلى المشروع فيظهر على خريطة الفرع.
 */
@Component({
  selector: 'app-study-request-form-dialog',
  imports: [DateInput, SearchSelect, SelectOption, ReactiveFormsModule, Modal, Alert, FormActions],
  styleUrls: ['../../../../shared/styles/data-tools.scss', '../../styles/study-form.scss'],
  styles: [
    `
    .request-options { gap: 16px; }
    .check-inline { display: flex; align-items: flex-start; gap: 8px; cursor: pointer; font-size: var(--text-base); }
    .check-inline input { margin-top: 3px; }
    @media (max-width: 760px) { .request-branch { grid-column: 1 / -1; } }
    @media (max-width: 640px) { .request-options { grid-template-columns: minmax(0, 1fr); } }
  `,
  ],
  templateUrl: './request-form-dialog.html',
})
export class StudyRequestFormDialog implements OnInit {
  private service = inject(StudyDocumentsService);
  private auth = inject(AuthService);
  private siteLookup = inject(SiteLookupService);
  private studyLookups = inject(StudyLookupsService);
  private beneficiaryReload = new Subject<void>();

  /** null = طلب جديد */
  request = input<StudyRequest | null>(null);
  saved = output<StudyRequest>();
  closed = output<void>();

  governorates = GOVERNORATES;
  lettersHint = LETTERS_AND_DIGITS_HINT;
  verbalNumber = VERBAL_REQUEST_NUMBER;
  /**
   * أُلغي تقديم طلب شفهي جديد (قرار المستخدم 2026-12-19): كل طلب جديد برقم الديوان الرسمي.
   * الطلب الشفهي المحفوظ يبقى شفهياً حتى يُسجَّل رقمه الرسمي (من هنا أو من «تسجيل الرقم الرسمي»).
   */
  allowVerbal = computed(() => !!this.request()?.isVerbal);
  urgencies = URGENCIES;
  workTypes = WORK_TYPES;
  saving = signal(false);
  error = signal('');
  private studyBranches = signal<StudyBranch[]>([]);
  studyBranchesLoading = signal(true);
  studyBranchError = signal('');
  /** الفعّالة، ويبقى فرع الطلب المحفوظ ظاهراً ولو عُطّل */
  studyBranchOptions = computed(() => {
    const current = this.request()?.studyBranchId;
    return this.studyBranches().filter((b) => b.isActive || b.id === current);
  });
  /** لنظرة المؤسسة قد تأتي أفرع دراسة من أكثر من فرع في النظام: يُذكر الفرع مع الاسم */
  manySystemBranches = computed(
    () => new Set(this.studyBranchOptions().map((b) => b.branchId)).size > 1,
  );
  /** قائمة مساعدة لم تُحمَّل (نقص صلاحية): يُقال في النموذج */
  missing = signal('');
  beneficiaries = signal<StudyLookup[]>([]);
  activeBeneficiaries = computed(() =>
    this.beneficiaries().filter((b) => b.isActive && b.code?.trim()),
  );
  beneficiariesLoading = signal(true);
  beneficiaryError = signal('');
  /** الجهة المحفوظة تبقى قابلة للاختيار بعد تعطيلها، ويُحفظ اسمها كما ورد في الطلب. */
  beneficiaryOptions = computed(() => {
    const current = this.request(),
      options = this.activeBeneficiaries();
    if (!current?.mainBeneficiaryId) return options;
    const configured = this.beneficiaries().find((b) => b.id === current.mainBeneficiaryId);
    const saved: StudyLookup = {
      id: current.mainBeneficiaryId,
      name: current.mainBeneficiary,
      code: configured ? configured.code : current.entityCode,
      isActive: configured?.isActive ?? false,
    };
    return options.some((b) => b.id === saved.id)
      ? options.map((b) => (b.id === saved.id ? saved : b))
      : [saved, ...options];
  });

  /** الجهات الفرعية الفعّالة للجهة الرئيسية المختارة (2026-12-10: قائمة بدل النص الحر) */
  private subBeneficiaries = signal<StudySubBeneficiary[]>([]);
  /** الجهة الرئيسية التي حُمّلت لها القائمة */
  private subMain = signal(0);
  private subReload = new Subject<number>();
  subLoading = signal(false);
  subError = signal('');
  readonly legacySub = LEGACY_SUB;
  /** الجهة الفرعية المحفوظة تبقى قابلة للاختيار بعد تعطيلها، باسمها المحفوظ في الطلب */
  subOptions = computed<SubOption[]>(() => {
    const r = this.request(),
      list: SubOption[] = this.subBeneficiaries();
    const savedId = r?.subBeneficiaryId;
    if (!savedId || this.subMain() !== r.mainBeneficiaryId || list.some((s) => s.id === savedId))
      return list;
    return [
      {
        id: savedId,
        mainBeneficiaryId: r.mainBeneficiaryId,
        name: r.subBeneficiary ?? '',
        isActive: false,
      },
      ...list,
    ];
  });
  /** نص قديم سبق جدول الجهات الفرعية: يُعرض خياراً ليبقى كما هو ما دامت الجهة الرئيسية نفسها */
  legacySubName = computed(() => {
    const r = this.request();
    return r && !r.subBeneficiaryId && r.subBeneficiary && this.subMain() === r.mainBeneficiaryId
      ? r.subBeneficiary
      : null;
  });

  /** حقل الموقع يظهر لمن يقرأ سجل المواقع (AnySiteView: ومنهم كاتب الطلب)؛ بدونها يبقى موقع الطلب كما هو */
  canPickSite = this.auth.hasAnyPermission(SITE_PICK_ACCESS);
  private allSites = signal<SiteOption[]>([]);
  private governorate = signal('');
  /** مواقع المحافظة المختارة، ويبقى الموقع المحفوظ في الطلب ظاهراً ولو خرج من القائمة */
  siteOptions = computed(() => {
    const code = this.governorate(),
      current = this.request()?.siteId;
    return this.allSites().filter((s) => s.governorateCode === code || s.id === current);
  });

  form = inject(FormBuilder).nonNullable.group({
    studyBranchId: [0, [Validators.required, Validators.min(1)]],
    /** طلب شفهي: لا رقم بعد، ويحفظ الخادم XXX */
    isVerbal: [false],
    requestNumber: [
      '',
      [
        Validators.required,
        Validators.pattern(/\S/),
        Validators.maxLength(30),
        lettersAndDigits,
        notVerbalPlaceholder,
      ],
    ],
    requestDate: [localDateInput(), Validators.required],
    urgency: [2, Validators.required],
    workType: [1, Validators.required],
    mainBeneficiaryId: [0, [Validators.required, Validators.min(1)]],
    /** 0 = بلا جهة فرعية، LEGACY_SUB = النص القديم كما هو */
    subBeneficiaryId: [0],
    entityCode: ['', [Validators.required, Validators.maxLength(30)]],
    governorateCode: ['', Validators.required],
    /** 0 = بلا موقع */
    siteId: [0],
    area: ['', Validators.maxLength(100)],
    cityOrVillage: ['', Validators.maxLength(100)],
    propertyNature: ['', Validators.maxLength(100)],
    ministryArchiveNumber: ['', Validators.maxLength(50)],
    ministryArchiveDate: [''],
    adminArchiveNumber: ['', Validators.maxLength(50)],
    adminArchiveDate: [''],
    beneficiaryArchiveNumber: ['', Validators.maxLength(50)],
    addedDate: [''],
    followerName: ['', Validators.maxLength(150)],
    /** رقم المتابع نص حر يقبل الرموز؛ الطول وحده حدّه */
    followerPhone: ['', Validators.maxLength(50)],
    notes: ['', Validators.maxLength(2000)],
  });

  constructor() {
    this.form.controls.mainBeneficiaryId.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.syncEntityCode());
    // تغيير الجهة الرئيسية يفرّغ جهة فرعية من الجهة السابقة (الخادم يرفضها) ويحمّل جهات الجديدة
    this.form.controls.mainBeneficiaryId.valueChanges
      .pipe(distinctUntilChanged(), takeUntilDestroyed())
      .subscribe((main) => {
        const sub = this.form.controls.subBeneficiaryId;
        const picked = this.subOptions().find((s) => s.id === sub.value);
        if (
          (picked && picked.mainBeneficiaryId !== main) ||
          (sub.value === LEGACY_SUB && main !== this.request()?.mainBeneficiaryId)
        )
          sub.setValue(0);
        this.subReload.next(main);
      });
    this.subReload
      .pipe(
        switchMap((main) => {
          this.subError.set('');
          if (!main) {
            this.subLoading.set(false);
            return of({ main, list: [] as StudySubBeneficiary[] });
          }
          this.subLoading.set(true);
          return this.studyLookups
            .subBeneficiaries({ mainBeneficiaryId: main, activeOnly: true })
            .pipe(
              map((list) => ({ main, list })),
              catchError(() => {
                this.subError.set('تعذّر تحميل الجهات الفرعية. أعد المحاولة.');
                return of({ main, list: [] as StudySubBeneficiary[] });
              }),
            );
        }),
        takeUntilDestroyed(),
      )
      .subscribe(({ main, list }) => {
        this.subBeneficiaries.set(list);
        this.subMain.set(main);
        this.subLoading.set(false);
      });
    this.beneficiaryReload
      .pipe(
        switchMap(() => {
          this.beneficiariesLoading.set(true);
          this.beneficiaryError.set('');
          return this.studyLookups.lookup('beneficiaries', !this.request()).pipe(
            catchError(() => {
              this.beneficiaryError.set('تعذّر تحميل الجهات المستفيدة. أعد المحاولة.');
              return of([] as StudyLookup[]);
            }),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe((list) => {
        this.beneficiaries.set(list);
        this.syncEntityCode();
        this.beneficiariesLoading.set(false);
      });
  }

  loadBeneficiaries() {
    this.beneficiaryReload.next();
  }

  loadSubBeneficiaries() {
    this.subReload.next(this.form.controls.mainBeneficiaryId.value);
  }

  loadStudyBranches() {
    this.studyBranchesLoading.set(true);
    this.studyBranchError.set('');
    this.studyLookups.studyBranches(!this.request()).subscribe({
      next: (list) => {
        this.studyBranches.set(list);
        this.studyBranchesLoading.set(false);
        const control = this.form.controls.studyBranchId,
          options = this.studyBranchOptions();
        if (!control.value && options.length === 1) control.setValue(options[0].id);
      },
      error: () => {
        this.studyBranchError.set('تعذّر تحميل أفرع الدراسة. أعد المحاولة.');
        this.studyBranchesLoading.set(false);
      },
    });
  }

  private syncEntityCode() {
    const beneficiary = this.beneficiaryOptions().find(
      (b) => b.id === this.form.controls.mainBeneficiaryId.value,
    );
    this.form.controls.entityCode.setValue(beneficiary?.code?.trim() ?? '');
  }

  private verbalWatch = this.form.controls.isVerbal.valueChanges
    .pipe(takeUntilDestroyed())
    .subscribe(() => this.applyVerbal());

  /** الطلب الشفهي بلا رقم: يُعطَّل الحقل ويُعرض XXX فيه */
  private applyVerbal() {
    const number = this.form.controls.requestNumber;
    if (this.form.controls.isVerbal.value) number.disable({ emitEvent: false });
    else number.enable({ emitEvent: false });
  }

  ngOnInit() {
    const r = this.request();
    if (r) {
      this.form.reset({
        studyBranchId: r.studyBranchId,
        isVerbal: !!r.isVerbal,
        requestNumber: r.isVerbal ? '' : r.requestNumber,
        requestDate: dateOnly(r.requestDate),
        urgency: r.urgency,
        workType: r.workType,
        mainBeneficiaryId: r.mainBeneficiaryId ?? 0,
        entityCode: r.entityCode ?? '',
        subBeneficiaryId: r.subBeneficiaryId ?? (r.subBeneficiary ? LEGACY_SUB : 0),
        governorateCode: r.governorateCode,
        siteId: r.siteId ?? 0,
        area: r.area ?? '',
        cityOrVillage: r.cityOrVillage ?? '',
        propertyNature: r.propertyNature ?? '',
        ministryArchiveNumber: r.ministryArchiveNumber ?? '',
        ministryArchiveDate: dateOnly(r.ministryArchiveDate),
        adminArchiveNumber: r.adminArchiveNumber ?? '',
        adminArchiveDate: dateOnly(r.adminArchiveDate),
        beneficiaryArchiveNumber: r.beneficiaryArchiveNumber ?? '',
        addedDate: dateOnly(r.addedDate),
        followerName: r.followerName ?? '',
        followerPhone: r.followerPhone ?? '',
        notes: r.notes ?? '',
      });
    }
    // فرع الدراسة يتغير في المسودة فقط
    if (r && r.status !== StudyDocumentStatus.Draft) this.form.controls.studyBranchId.disable();
    this.applyVerbal();
    this.loadStudyBranches();
    this.loadBeneficiaries();
    this.governorate.set(this.form.controls.governorateCode.value);
    this.form.controls.governorateCode.valueChanges.subscribe((code) => {
      this.governorate.set(code);
      // موقع من محافظة أخرى لا يصلح للمحافظة الجديدة
      const site = this.allSites().find((s) => s.id === this.form.controls.siteId.value);
      if (site && site.governorateCode !== code) this.form.controls.siteId.setValue(0);
    });
    if (this.canPickSite) {
      this.siteLookup
        .all()
        .pipe(orEmpty(() => this.missing.set('تعذّر تحميل المواقع — يبقى موقع الطلب كما هو.')))
        .subscribe((list) => this.allSites.set(list));
    }
  }

  save() {
    this.form.markAllAsTouched();
    if (
      this.form.invalid ||
      this.saving() ||
      this.beneficiariesLoading() ||
      this.beneficiaryError() ||
      this.studyBranchesLoading() ||
      this.studyBranchError()
    )
      return;
    const v = this.form.getRawValue();
    const r = this.request();
    const beneficiary = this.beneficiaryOptions().find((b) => b.id === v.mainBeneficiaryId);
    if (!beneficiary?.code?.trim()) return;
    const verbal = v.isVerbal && this.allowVerbal();
    const body: StudyRequestInput = {
      isVerbal: verbal,
      requestNumber: verbal ? VERBAL_REQUEST_NUMBER : v.requestNumber.trim(),
      requestDate: v.requestDate,
      urgency: v.urgency,
      workType: v.workType,
      mainBeneficiaryId: beneficiary.id,
      mainBeneficiary: beneficiary.name,
      subBeneficiaryId: v.subBeneficiaryId > 0 ? v.subBeneficiaryId : null,
      // النص القديم يبقى إن أُعيد كما هو؛ اختيار جهة من القائمة أو «بلا جهة» يستبدله
      subBeneficiary: v.subBeneficiaryId === LEGACY_SUB ? this.legacySubName() : null,
      entityCode: beneficiary.code.trim(),
      governorateCode: v.governorateCode,
      area: optional(v.area),
      cityOrVillage: optional(v.cityOrVillage),
      propertyNature: optional(v.propertyNature),
      diwanRequestNumber: r?.diwanRequestNumber ?? null,
      ministryArchiveNumber: optional(v.ministryArchiveNumber),
      ministryArchiveDate: v.ministryArchiveDate || null,
      adminArchiveNumber: optional(v.adminArchiveNumber),
      adminArchiveDate: v.adminArchiveDate || null,
      beneficiaryArchiveNumber: optional(v.beneficiaryArchiveNumber),
      addedDate: v.addedDate || null,
      followerName: optional(v.followerName),
      followerPhone: optional(v.followerPhone),
      notes: optional(v.notes),
      // بلا صلاحية المواقع لا يظهر الحقل: يبقى موقع الطلب القائم كما هو
      siteId: this.canPickSite ? v.siteId || null : (r?.siteId ?? null),
      studyBranchId: v.studyBranchId,
      rowVersion: r?.rowVersion ?? null,
    };
    const call = r
      ? this.service.update('requests', r.id, body)
      : this.service.create('requests', body);
    trackRequest(call, this.saving, this.error, (saved) => this.saved.emit(saved));
  }
}
