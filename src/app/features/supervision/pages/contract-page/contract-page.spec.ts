import { supervisionTest } from '../../testing/supervision-testing';
import { ContractPage } from './contract-page';

const TERMS = {
  dailyPenaltyPercent: 0.1,
  penaltyDoublesEveryDays: null,
  penaltyCapPercent: 20,
  maxDelayDays: null,
  finalGuaranteePercent: 10,
  retentionPercent: 5,
  changeLimitPercent: 25,
  warrantyMonths: 12,
};
const CONTRACT = {
  id: 4,
  projectId: 1,
  projectName: 'مدرسة',
  contractorId: 9,
  contractorName: 'شركة البناء',
  number: null,
  title: 'الأعمال الكهربائية',
  status: 1,
  statusName: 'قيد الإعداد',
  closingReason: null,
  currency: 1,
  value: 150,
  changesValue: 0,
  currentValue: 150,
  durationDays: 90,
  extensionDays: 0,
  currentDurationDays: 90,
  justifiedDays: 0,
  changeLimit: {
    limitPercent: 25,
    limitValue: 37.5,
    increases: 0,
    increasePercent: 0,
    decreases: 0,
    decreasePercent: 0,
    isNear: false,
    isOver: false,
  },
  suggestedWarnings: [] as object[],
  contractDate: null,
  certifiedDate: null,
  commencementDate: null,
  terms: TERMS,
  itemsCount: 1,
  itemsTotal: 150,
  finalGuaranteeRequired: 15,
  finalGuaranteeHeld: 0,
  finalGuaranteeExempt: true,
  followUp: { elapsedPercent: null, progressPercent: null, openFindings: null },
  warnings: ['بنود كميتها مع عقود المشروع الأخرى أكبر من كمية جدول الكميات: 1'],
  createdByName: 'مدير',
  createdAt: '2026-12-20T10:00:00',
  rowVersion: 'v1',
  items: [
    {
      id: 1,
      boqItemId: 8,
      code: 'A1',
      description: 'كابل',
      unit: 'م',
      quantity: 30,
      quantityChange: 0,
      currentQuantity: 30,
      unitPrice: 5,
      total: 150,
      boqQuantity: 40,
      otherContractsQuantity: 20,
    },
  ],
  canEdit: true,
  canSign: true,
  canCertify: false,
  canReturnToPreparation: false,
  canCancel: true,
  canTerminate: false,
  canDelete: false,
};

describe('ContractPage', () => {
  function open(contract: object = {}) {
    const t = supervisionTest({ id: 4 });
    const view = t.create(ContractPage);
    t.answer('SupervisionContracts/Get/4', { ...CONTRACT, ...contract });
    view.fixture.detectChanges();
    return { ...t, ...view };
  }

  it('shows warnings, the exemption, and an item that goes beyond the bill', () => {
    const { text, el } = open();
    expect(text()).toContain('أكبر من كمية جدول الكميات: 1');
    expect(text()).toContain('معفى');
    expect(el.querySelector('td.num.late')!.textContent).toContain('30');
  });

  it('بعد أوامر التغيير: المعمول به مع الأصلي بجانبه، والإنذار المقترح بزرّه', () => {
    const { text, button } = open({
      changesValue: 30,
      currentValue: 180,
      extensionDays: 10,
      currentDurationDays: 100,
      suggestedWarnings: [{ reason: 1, reasonName: 'تأخر في التنفيذ', why: 'فاتت مدته' }],
    });
    expect(text()).toContain('180');
    expect(text()).toContain('الأصلية 150');
    expect(text()).toContain('الأصلية 90 يوماً');
    expect(button('إعداد إنذار')).toBeDefined();
  });

  it('records signing with its number and date', () => {
    const { button, fixture, el, sent, http, text } = open();
    button('تسجيل التوقيع')!.click();
    fixture.detectChanges();
    const dialog = fixture.debugElement.query(
      (n) => n.nativeElement === el.querySelector('app-contract-date-dialog'),
    ).componentInstance;
    dialog.save();
    fixture.detectChanges();
    http.expectNone((r) => r.method === 'PUT');
    expect(text()).toContain('اكتب رقم العقد الرسمي');
    dialog.form.setValue({ number: ' 15/م ', date: '2026-12-22' });
    dialog.save();
    const request = sent('PUT', 'SupervisionContracts/Sign/4');
    expect(request.request.body).toEqual({
      number: '15/م',
      contractDate: '2026-12-22',
      rowVersion: 'v1',
    });
    request.flush({
      ...CONTRACT,
      number: '15/م',
      status: 2,
      statusName: 'موقّع بانتظار التصديق',
      canSign: false,
      canCertify: true,
    });
    fixture.detectChanges();
    expect(button('تسجيل التصديق')).toBeDefined();
    expect(el.querySelector('app-contract-date-dialog')).toBeNull();
  });

  it('keeps the reason dialog open with the server message when closing is refused', () => {
    const { button, fixture, el, sent, text } = open();
    button('إلغاء العقد')!.click();
    fixture.detectChanges();
    const box = el.querySelector<HTMLTextAreaElement>('app-reason-dialog textarea')!;
    box.value = 'اعتذر المقاول';
    box.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    el.querySelector<HTMLFormElement>('app-reason-dialog form')!.dispatchEvent(new Event('submit'));
    sent('PUT', 'SupervisionContracts/Cancel/4').flush(
      { message: 'عُدّل العقد من مستخدم آخر' },
      { status: 409, statusText: 'Conflict' },
    );
    fixture.detectChanges();
    expect(el.querySelector('app-reason-dialog')).not.toBeNull();
    expect(text()).toContain('عُدّل العقد من مستخدم آخر');
  });

  it('puts time and work side by side once it has commenced', () => {
    const { text } = open({
      status: 4,
      statusName: 'قيد التنفيذ',
      commencementDate: '2026-12-10',
      plannedEndDate: '2027-03-10',
      followUp: {
        elapsedPercent: 40,
        progressPercent: 25,
        progressIsMeasured: false,
        daysLeft: 54,
        delayDays: 0,
        executedValue: null,
        openFindings: null,
      },
    });
    expect(text()).toContain('الإنجاز خلف المدة بـ 15 نقطة');
    expect(text()).toContain('بقي 54 يوماً');
  });

  it('lists what is missing before signing, without blocking it', () => {
    const items = [{ ...CONTRACT.items[0], unitPrice: 0 }];
    const { button, fixture, answer, text } = open({ items, usdToSypRate: null });
    expect(text()).toContain('فيه بنود بسعر صفر: 1');
    button('تسجيل التوقيع')!.click();
    fixture.detectChanges();
    answer('SupervisionContracts/Checklist/4', {
      contractId: 4,
      missing: 2,
      items: [1, 2, 3].map((itemId) => ({ itemId, text: 'بند', isAvailable: null, note: null })),
      rowVersion: 'v1',
      canEdit: true,
    });
    fixture.detectChanges();
    expect(text()).toContain('بنود بسعر صفر: 1.');
    expect(text()).toContain('بلا سعر صرف');
    expect(text()).toContain('بطاقة التحقق: 2 من 3');
    expect(button('تسجيل التوقيع')!.disabled).toBe(false);
  });
});
