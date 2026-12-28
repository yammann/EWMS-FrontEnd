import { penaltyCalculation, penaltyFixture } from '../../testing/penalty-fixture';
import { supervisionTest } from '../../testing/supervision-testing';
import { PenaltyFormDialog } from './penalty-form-dialog';

const contract = {
  id: 12,
  number: '15',
  title: 'الأعمال المدنية',
  status: 5,
  actualEndDate: '2026-12-01T00:00:00',
};
const CALCULATE = 'SupervisionPenalties/Calculate';

describe('PenaltyFormDialog', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('تغيير الأيام المبررة أو الكشوف يعيد الحساب في الخادم', () => {
    const t = supervisionTest();
    const { c } = t.create(PenaltyFormDialog, { contract });
    t.answer(CALCULATE, { ...penaltyCalculation, justifiedDays: 0, effectiveDays: 126 });
    c.form.patchValue({ justifiedDays: 45, statementsTotal: 110_000 });
    vi.advanceTimersByTime(300);
    const { request } = t.http.expectOne((r) => r.url.includes(CALCULATE));
    expect(request.urlWithParams).toContain('justifiedDays=45');
    expect(request.urlWithParams).toContain('statementsTotal=110000');
    expect(request.urlWithParams).not.toContain('delayTo');
    expect(c.calculating()).toBe(true);
  });

  it('مثال الفرع سطراً سطراً: 147 ناقص 21 جمعة و45 مبررة = 81 عند السقف، وما لا يغيّره لا يعيده', () => {
    const t = supervisionTest();
    const { c, text, fixture } = t.create(PenaltyFormDialog, { contract });
    t.answer(CALCULATE, penaltyCalculation);
    fixture.detectChanges();
    expect(text()).toContain('إلى 2026/12/01147');
    expect(text()).toContain('أيام التأخير81 يوماً');
    expect(text()).toContain('تتضاعف كل 15 يوماً، وسقفها 20%');
    expect(text()).toContain('من مجموع الكشوف النهائية');
    expect(text()).toContain('مبلغ الغرامة22,000');
    c.form.patchValue({ summary: 'ملاحظة', documentDate: '2026-12-26' });
    vi.advanceTimersByTime(300);
    t.http.expectNone((r) => r.url.includes(CALCULATE));
    c.save();
    expect(t.sent('POST', 'SupervisionPenalties/Create').request.body).toEqual({
      contractId: 12,
      justifiedDays: 0,
      statementsTotal: null,
      delayTo: null,
      paperNumber: null,
      documentDate: '2026-12-26',
      summary: 'ملاحظة',
      rowVersion: null,
    });
  });

  it('عقد لم يتأخر: سبب الخادم بدل الحساب', () => {
    const t = supervisionTest();
    const { text, fixture } = t.create(PenaltyFormDialog, { contract });
    t.http
      .expectOne((r) => r.url.includes(CALCULATE))
      .error(new ProgressEvent('error'), { status: 400, statusText: 'لا تأخير في هذا العقد' });
    fixture.detectChanges();
    expect(text()).toContain('لا تأخير في هذا العقد');
  });

  it('عقد مفسوخ بلا انتهاء مسجَّل: لا حساب قبل آخر يوم في التأخير، ويُرسل معه', () => {
    const t = supervisionTest();
    const terminated = { ...contract, status: 8, actualEndDate: null };
    const { c, text, fixture } = t.create(PenaltyFormDialog, { contract: terminated });
    t.http.expectNone((r) => r.url.includes(CALCULATE));
    expect(text()).toContain('اكتب آخر يوم في التأخير لتُحسب الغرامة');
    c.form.patchValue({ documentDate: '2026-12-26' });
    c.save();
    fixture.detectChanges();
    expect(text()).toContain('أدخل آخر يوم في التأخير');
    c.form.patchValue({ delayTo: '2026-11-30' });
    vi.advanceTimersByTime(300);
    expect(t.http.expectOne((r) => r.url.includes(CALCULATE)).request.urlWithParams).toContain(
      'delayTo=2026-11-30',
    );
    c.save();
    expect(t.sent('POST', 'SupervisionPenalties/Create').request.body.delayTo).toBe('2026-11-30');
  });

  it('التعديل يبدأ بحسابه المحفوظ، ولعقد مفسوخ يبقى آخر يومه', () => {
    const t = supervisionTest();
    const { c, text } = t.create(PenaltyFormDialog, {
      penalty: penaltyFixture(
        {},
        { contract: { id: 12, title: 'الأعمال المدنية', status: 8, actualEndDate: null } },
      ),
    });
    t.http.expectNone((r) => r.url.includes(CALCULATE));
    expect(text()).toContain('81 يوماً');
    c.save();
    expect(t.sent('PUT', 'SupervisionPenalties/Update/23').request.body).toMatchObject({
      delayTo: '2026-12-01',
      justifiedDays: 45,
      statementsTotal: 110_000,
      rowVersion: 'v1',
    });
  });
});
