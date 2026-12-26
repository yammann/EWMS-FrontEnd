import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { AuthService } from '@core/services/auth.service';
import { StudyRequestFormDialog } from './request-form-dialog';
import { StudyLookup, StudyRequest } from '../../data-access/studies.models';

const BENEFICIARIES: StudyLookup[] = [
  { id: 7, name: 'الجهة الأولى', code: '0007', isActive: true },
  { id: 8, name: 'الجهة الثانية', code: '0008', isActive: true },
];
const BENEFICIARY_URL = '/api/StudyLookups/Beneficiaries/GetAll?activeOnly=true';
const BRANCHES = [{ id: 4, branchId: 1, branchName: 'الدراسات', name: 'المركزية', isActive: true }];

const SITES = [
  { id: 1, name: 'موقع دمشق', governorateCode: 'SY02', governorateName: 'دمشق' },
  { id: 2, name: 'موقع حلب', governorateCode: 'SY07', governorateName: 'حلب' },
  { id: 3, name: 'موقع ثانٍ في دمشق', governorateCode: 'SY02', governorateName: 'دمشق' },
];

function open(
  canSeeSites: boolean,
  request: Partial<StudyRequest> | null = null,
  beneficiaries: StudyLookup[] | null = BENEFICIARIES,
  branches: object[] = BRANCHES,
) {
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      {
        provide: AuthService,
        useValue: { hasPermission: () => false, hasAnyPermission: () => canSeeSites },
      },
    ],
  });
  const fixture = TestBed.createComponent(StudyRequestFormDialog);
  if (request) fixture.componentRef.setInput('request', request);
  fixture.detectChanges();
  const http = TestBed.inject(HttpTestingController);
  http
    .expectOne('/api/StudyLookups/StudyBranches/GetAll' + (request ? '' : '?activeOnly=true'))
    .flush(branches);
  if (beneficiaries)
    http
      .expectOne(request ? '/api/StudyLookups/Beneficiaries/GetAll' : BENEFICIARY_URL)
      .flush(beneficiaries);
  return { fixture, http, form: fixture.componentInstance.form, c: fixture.componentInstance };
}

const SUB_URL = '/api/StudyLookups/SubBeneficiaries/GetAll';
/** اختيار الجهة الرئيسية يحمّل جهاتها الفرعية: يُجاب ما بقي مفتوحاً منها قبل verify */
function flushSubs(list: object[] = []) {
  TestBed.inject(HttpTestingController)
    .match((r) => r.url.startsWith(SUB_URL))
    .forEach((r) => {
      if (!r.cancelled) r.flush(list);
    });
}

describe('StudyRequestFormDialog site picking', () => {
  it('offers only the sites of the chosen governorate and clears a site that no longer fits', () => {
    const { fixture, http, form, c } = open(true);
    http.expectOne('/api/Sites/GetAll').flush(SITES);
    form.controls.governorateCode.setValue('SY02');
    expect(c.siteOptions().map((s) => s.id)).toEqual([1, 3]);
    form.controls.siteId.setValue(3);
    form.controls.governorateCode.setValue('SY07');
    expect(form.controls.siteId.value).toBe(0);
    expect(c.siteOptions().map((s) => s.id)).toEqual([2]);
    fixture.detectChanges();
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('app-select[formControlName=siteId]'),
    ).not.toBeNull();
  });

  it('hides the field and never loads sites without the site permission', () => {
    const { fixture, http } = open(false);
    http.expectNone('/api/Sites/GetAll');
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('app-select[formControlName=siteId]'),
    ).toBeNull();
  });
});

describe('StudyRequestFormDialog beneficiaries', () => {
  afterEach(() => {
    flushSubs();
    TestBed.inject(HttpTestingController).verify();
  });

  it('requires a selection and sends its numeric id and name when the user selects an active beneficiary', () => {
    const { fixture, http, form, c } = open(false);
    form.patchValue({ governorateCode: 'SY02', requestNumber: '001/د/2026' });
    c.save();
    expect(form.controls.mainBeneficiaryId.invalid).toBe(true);
    http.expectNone('/api/StudyRequests/Create');

    fixture.detectChanges();
    (fixture.nativeElement as HTMLElement)
      .querySelector<HTMLButtonElement>(
        'app-select[formControlName=mainBeneficiaryId] .ss-trigger',
      )!
      .click();
    fixture.detectChanges();
    document.querySelectorAll<HTMLElement>('.ss-option')[2].click();
    expect(form.controls.mainBeneficiaryId.value).toBe(8);
    expect(form.controls.entityCode.value).toBe('0008');
    fixture.detectChanges();
    const codeInput = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>(
      'input[formControlName=entityCode]',
    )!;
    expect(codeInput.readOnly).toBe(true);
    expect(codeInput.value).toBe('0008');
    c.save();
    const create = http.expectOne('/api/StudyRequests/Create');
    expect(create.request.method).toBe('POST');
    expect(create.request.body).toMatchObject({
      mainBeneficiaryId: 8,
      mainBeneficiary: 'الجهة الثانية',
      entityCode: '0008',
    });
    create.flush({ id: 1 });
  });

  it('keeps a saved inactive beneficiary and its original name when editing', () => {
    const { fixture, http, form, c } = open(
      false,
      {
        id: 10,
        requestNumber: '001/د/2026',
        mainBeneficiaryId: 9,
        mainBeneficiary: 'الجهة القديمة',
        requestDate: '2026-11-18',
        governorateCode: 'SY02',
        urgency: 2,
        workType: 1,
        studyBranchId: 4,
        status: 1,
        entityCode: 'OLD',
      },
      [...BENEFICIARIES, { id: 9, name: 'جهة معطلة', code: '0009', isActive: false }],
    );
    fixture.detectChanges();
    expect(form.controls.mainBeneficiaryId.value).toBe(9);
    expect(form.controls.entityCode.value).toBe('0009');
    const trigger = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(
      'app-select[formControlName=mainBeneficiaryId] .ss-trigger',
    )!;
    expect(trigger.textContent).toContain('الجهة القديمة');
    c.save();
    const update = http.expectOne('/api/StudyRequests/Update/10');
    expect(update.request.body).toMatchObject({
      mainBeneficiaryId: 9,
      mainBeneficiary: 'الجهة القديمة',
      entityCode: '0009',
    });
    update.flush({ id: 10 });
  });

  it('preserves the saved name after a beneficiary is renamed in settings', () => {
    const { c } = open(false, { mainBeneficiaryId: 7, mainBeneficiary: 'الاسم عند تسجيل الطلب' });
    expect(c.beneficiaryOptions().find((b) => b.id === 7)?.name).toBe('الاسم عند تسجيل الطلب');
  });

  it('excludes inactive beneficiaries from a new request and explains an empty list', () => {
    const { fixture, c } = open(false, null, [
      { id: 9, name: 'جهة معطلة', code: '0009', isActive: false },
      { id: 10, name: 'جهة بلا رمز', code: null, isActive: true },
    ]);
    fixture.detectChanges();
    expect(c.beneficiaryOptions()).toEqual([]);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'لا توجد جهات مستفيدة فعالة',
    );
  });

  it('shows a load error and supports retrying without losing the other form values', () => {
    const { fixture, http, form, c } = open(false, null, null);
    form.controls.followerName.setValue('المتابع');
    http.expectOne(BENEFICIARY_URL).flush({}, { status: 500, statusText: 'Server error' });
    fixture.detectChanges();
    expect(c.beneficiaryError()).toContain('تعذّر تحميل');
    const retry = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('button'),
    ).find((b) => b.textContent?.includes('إعادة المحاولة'))!;
    retry.click();
    http.expectOne(BENEFICIARY_URL).flush(BENEFICIARIES);
    expect(c.beneficiaryError()).toBe('');
    expect(c.beneficiariesLoading()).toBe(false);
    expect(c.beneficiaryOptions()).toHaveLength(2);
    expect(form.controls.followerName.value).toBe('المتابع');
  });

  it('updates the code when switching beneficiary and clears it when no beneficiary is selected', () => {
    const { form } = open(false);
    form.controls.mainBeneficiaryId.setValue(7);
    expect(form.controls.entityCode.value).toBe('0007');
    form.controls.mainBeneficiaryId.setValue(8);
    expect(form.controls.entityCode.value).toBe('0008');
    form.controls.mainBeneficiaryId.setValue(0);
    expect(form.controls.entityCode.value).toBe('');
    expect(form.controls.entityCode.hasError('required')).toBe(true);
  });

  it('uses the configured code even if the readonly form control is changed programmatically', () => {
    const { http, form, c } = open(false);
    form.patchValue({ mainBeneficiaryId: 7, governorateCode: 'SY02', requestNumber: '001/د/2026' });
    form.controls.entityCode.setValue('FORGED');
    c.save();
    const create = http.expectOne('/api/StudyRequests/Create');
    expect(create.request.body.entityCode).toBe('0007');
    create.flush({ id: 1 });
  });

  it('requires completing the code in settings when a saved beneficiary has no configured code', () => {
    const { fixture, http, form, c } = open(
      false,
      {
        id: 10,
        mainBeneficiaryId: 9,
        mainBeneficiary: 'جهة قديمة',
        entityCode: 'OLD',
        requestDate: '2026-11-18',
        governorateCode: 'SY02',
        urgency: 2,
        workType: 1,
        studyBranchId: 4,
        status: 1,
      },
      [{ id: 9, name: 'جهة قديمة', code: null, isActive: true }],
    );
    fixture.detectChanges();
    expect(form.controls.entityCode.value).toBe('');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('أكمل رمز هذه الجهة');
    c.save();
    http.expectNone('/api/StudyRequests/Update/10');
  });
});

describe('StudyRequestFormDialog manual request number', () => {
  afterEach(() => {
    flushSubs();
    TestBed.inject(HttpTestingController).verify();
  });

  it.each([
    ['', 'أدخل رقم الطلب.'],
    ['   ', 'أدخل رقم الطلب.'],
    ['1'.repeat(31), 'الحد الأقصى 30 حرفاً.'],
  ])('blocks saving an invalid request number: %j', (requestNumber, message) => {
    const { fixture, http, form, c } = open(false);
    form.patchValue({ mainBeneficiaryId: 7, governorateCode: 'SY02', requestNumber });
    c.save();
    fixture.detectChanges();
    expect(form.controls.requestNumber.invalid).toBe(true);
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('#study-request-number-error')
        ?.textContent,
    ).toBe(message);
    http.expectNone('/api/StudyRequests/Create');
  });

  it('sends the number entered by the user with leading zeros and punctuation preserved', () => {
    const { fixture, http, form, c } = open(false);
    form.patchValue({ mainBeneficiaryId: 7, governorateCode: 'SY02' });
    const input = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>(
      'input[formControlName=requestNumber]',
    )!;
    expect(input.required).toBe(true);
    expect(input.readOnly).toBe(false);
    input.value = '  ٠٠١/د/2026  ';
    input.dispatchEvent(new Event('input'));
    c.save();
    const create = http.expectOne('/api/StudyRequests/Create');
    expect(create.request.body.requestNumber).toBe('٠٠١/د/2026');
    create.flush({ id: 1, requestNumber: '٠٠١/د/2026' });
  });

  it('loads and updates the manual number while preserving historical archive data', () => {
    const { http, form, c } = open(false, {
      id: 10,
      requestNumber: '001/2026',
      diwanRequestNumber: 'رقم أرشيف سابق',
      mainBeneficiaryId: 7,
      mainBeneficiary: BENEFICIARIES[0].name,
      requestDate: '2026-11-18',
      governorateCode: 'SY02',
      urgency: 2,
      workType: 1,
      studyBranchId: 4,
      status: 1,
      rowVersion: 'version',
    });
    expect(form.controls.requestNumber.value).toBe('001/2026');
    form.controls.requestNumber.setValue(' 002/2026 ');
    c.save();
    const update = http.expectOne('/api/StudyRequests/Update/10');
    expect(update.request.body).toMatchObject({
      requestNumber: '002/2026',
      diwanRequestNumber: 'رقم أرشيف سابق',
      rowVersion: 'version',
    });
    update.flush({ id: 10, requestNumber: '002/2026' });
  });
});

describe('StudyRequestFormDialog study branch and follower number', () => {
  afterEach(() => {
    flushSubs();
    TestBed.inject(HttpTestingController).verify();
  });
  const TWO = [
    ...BRANCHES,
    { id: 5, branchId: 1, branchName: 'الدراسات', name: 'الشمالية', isActive: true },
  ];

  it('requires a study branch and sends it instead of the old branchId', () => {
    const { http, form, c } = open(false, null, BENEFICIARIES, TWO);
    form.patchValue({ mainBeneficiaryId: 7, governorateCode: 'SY02', requestNumber: '1' });
    c.save();
    expect(form.controls.studyBranchId.invalid).toBe(true);
    http.expectNone('/api/StudyRequests/Create');
    form.controls.studyBranchId.setValue(5);
    c.save();
    const create = http.expectOne('/api/StudyRequests/Create');
    expect(create.request.body.studyBranchId).toBe(5);
    expect(create.request.body).not.toHaveProperty('branchId');
    create.flush({ id: 1 });
  });

  it('preselects the only available study branch', () => {
    expect(open(false).form.controls.studyBranchId.value).toBe(4);
  });

  it('locks the study branch outside drafts but still sends it', () => {
    const { http, form, c } = open(false, {
      id: 10,
      status: 4,
      studyBranchId: 4,
      requestNumber: '1',
      requestDate: '2026-11-18',
      mainBeneficiaryId: 7,
      mainBeneficiary: 'الجهة الأولى',
      governorateCode: 'SY02',
      urgency: 2,
      workType: 1,
    });
    expect(form.controls.studyBranchId.disabled).toBe(true);
    c.save();
    const update = http.expectOne('/api/StudyRequests/Update/10');
    expect(update.request.body.studyBranchId).toBe(4);
    update.flush({ id: 10 });
  });

  it('offers no verbal option for a new request, and refuses XXX as an official number', () => {
    const { http, form, c, fixture } = open(false);
    expect(c.allowVerbal()).toBe(false);
    expect((fixture.nativeElement as HTMLElement).textContent).not.toContain('طلب شفهي');
    form.patchValue({ mainBeneficiaryId: 7, governorateCode: 'SY02', requestNumber: 'xxx' });
    expect(form.controls.requestNumber.hasError('verbalNumber')).toBe(true);
    form.controls.requestNumber.setValue('4150/ص');
    c.save();
    const create = http.expectOne('/api/StudyRequests/Create');
    expect(create.request.body).toMatchObject({ isVerbal: false, requestNumber: '4150/ص' });
    create.flush({ id: 1 });
  });

  it('opens a verbal request with an empty, locked number field', () => {
    const { form } = open(false, {
      id: 10,
      status: 1,
      isVerbal: true,
      studyBranchId: 4,
      requestNumber: 'XXX',
      requestDate: '2026-11-18',
      mainBeneficiaryId: 7,
      mainBeneficiary: 'الجهة الأولى',
      governorateCode: 'SY02',
      urgency: 2,
      workType: 1,
    });
    expect(form.controls.isVerbal.value).toBe(true);
    expect(form.controls.requestNumber.disabled).toBe(true);
    form.controls.isVerbal.setValue(false);
    expect(form.controls.requestNumber.enabled).toBe(true);
    expect(form.controls.requestNumber.value).toBe('');
  });

  it('accepts any symbol in the follower number, limited only by length', () => {
    const { http, form, c } = open(false);
    form.patchValue({ mainBeneficiaryId: 7, governorateCode: 'SY02', requestNumber: '1' });
    form.controls.followerPhone.setValue('x'.repeat(51));
    expect(form.controls.followerPhone.invalid).toBe(true);
    form.controls.followerPhone.setValue('  +963 (11) #12.5_ب  ');
    c.save();
    const create = http.expectOne('/api/StudyRequests/Create');
    expect(create.request.body.followerPhone).toBe('+963 (11) #12.5_ب');
    create.flush({ id: 1 });
  });

  it('allows only letters and digits (with space, - and /) in the request number', () => {
    const { http, form, c } = open(false);
    form.patchValue({ mainBeneficiaryId: 7, governorateCode: 'SY02' });
    for (const bad of ['12.5', '#12', '--/']) {
      form.controls.requestNumber.setValue(bad);
      expect(form.controls.requestNumber.hasError('lettersAndDigits')).toBe(true);
    }
    form.controls.requestNumber.setValue('٠٠١/د-2026');
    c.save();
    http.expectOne('/api/StudyRequests/Create').flush({ id: 1 });
  });
});

describe('StudyRequestFormDialog sub-beneficiaries', () => {
  afterEach(() => {
    flushSubs();
    TestBed.inject(HttpTestingController).verify();
  });
  const sub = (main: number) => `${SUB_URL}?mainBeneficiaryId=${main}&activeOnly=true`;
  const SAVED: Partial<StudyRequest> = {
    id: 10,
    status: 1,
    studyBranchId: 4,
    requestNumber: '1',
    requestDate: '2026-11-18',
    mainBeneficiaryId: 7,
    mainBeneficiary: 'الجهة الأولى',
    governorateCode: 'SY02',
    urgency: 2,
    workType: 1,
  };

  it('loads the active sub-beneficiaries of the chosen main one, sends the id and clears it when the main one changes', () => {
    const { http, form, c } = open(false);
    form.patchValue({ mainBeneficiaryId: 7, governorateCode: 'SY02', requestNumber: '1' });
    http
      .expectOne(sub(7))
      .flush([{ id: 21, mainBeneficiaryId: 7, name: 'اللواء الأول', isActive: true }]);
    expect(c.subOptions().map((s) => s.id)).toEqual([21]);
    form.controls.subBeneficiaryId.setValue(21);
    c.save();
    const create = http.expectOne('/api/StudyRequests/Create');
    expect(create.request.body).toMatchObject({ subBeneficiaryId: 21, subBeneficiary: null });
    create.flush({ id: 1 });

    form.controls.mainBeneficiaryId.setValue(8);
    expect(form.controls.subBeneficiaryId.value).toBe(0);
    http.expectOne(sub(8)).flush([]);
  });

  it('keeps a saved inactive sub-beneficiary under its saved name', () => {
    const { http, form, c } = open(false, {
      ...SAVED,
      subBeneficiaryId: 30,
      subBeneficiary: 'الاسم المحفوظ',
    });
    http
      .expectOne(sub(7))
      .flush([{ id: 21, mainBeneficiaryId: 7, name: 'اللواء الأول', isActive: true }]);
    expect(form.controls.subBeneficiaryId.value).toBe(30);
    expect(c.subOptions()[0]).toMatchObject({ id: 30, name: 'الاسم المحفوظ', isActive: false });
    c.save();
    const update = http.expectOne('/api/StudyRequests/Update/10');
    expect(update.request.body.subBeneficiaryId).toBe(30);
    update.flush({ id: 10 });
  });

  it('returns old free text unchanged, and drops it when "no sub-beneficiary" is picked', () => {
    const { http, form, c } = open(false, {
      ...SAVED,
      subBeneficiaryId: null,
      subBeneficiary: 'نص قديم',
    });
    http.expectOne(sub(7)).flush([]);
    expect(c.legacySubName()).toBe('نص قديم');
    c.save();
    const first = http.expectOne('/api/StudyRequests/Update/10');
    expect(first.request.body).toMatchObject({ subBeneficiaryId: null, subBeneficiary: 'نص قديم' });
    first.flush({ id: 10 });

    form.controls.subBeneficiaryId.setValue(0);
    c.save();
    const second = http.expectOne('/api/StudyRequests/Update/10');
    expect(second.request.body).toMatchObject({ subBeneficiaryId: null, subBeneficiary: null });
    second.flush({ id: 10 });
  });
});
