import { localDateInput, localDateTimeInput } from '@core/utils/format';
import { SupervisionTender } from '../../data-access/supervision.models';
import { supervisionTest } from '../../testing/supervision-testing';
import { bidSample, sessionSample, tenderSample } from '../../testing/tender-samples';
import { personForm } from '../../utils/people-form';
import { SessionFormDialog } from './session-form-dialog';

const HELD = localDateTimeInput(new Date(Date.now() - 3_600_000));
const TODAY = localDateInput();

describe('SessionFormDialog', () => {
  function open(inputs: object, validCommittees = 1) {
    const t = supervisionTest();
    const view = t.create(SessionFormDialog, { ...inputs });
    t.answer('SupervisionLookups/Employees', []);
    t.answer(
      'SupervisionTenderSessions/Committees/5',
      validCommittees ? [{ id: 60, number: 'TOC-26-0001', isDefault: true }] : [],
    );
    view.fixture.detectChanges();
    return { ...t, ...view };
  }
  const add = (tender: Partial<SupervisionTender>, validCommittees?: number) =>
    open({ tender: tenderSample(tender) }, validCommittees);

  it('writes a session with the committee in force and its complementary members', () => {
    const { c, sent } = add({ status: 4, canAddSession: 1 });
    c.form.patchValue({ heldAt: HELD, countMatches: true, noBanned: true });
    c.form.controls.members.push(personForm({ userId: 51, role: 4 }));
    c.save();
    expect(sent('POST', 'SupervisionTenderSessions/Create').request.body).toMatchObject({
      tenderId: 5,
      heldAt: HELD,
      documentDate: TODAY,
      committeeDocumentId: null,
      countMatches: true,
      noBanned: true,
      noKinship: false,
      recommendedBidId: null,
      isUnanimous: null,
      members: [{ userId: 51, role: 4, jobTitle: null }],
    });
  });

  it('إقرارا المالية بنعم ولا، ويُرسلان دائماً؛ وغير المالية بلاهما', () => {
    const { c, sent, fixture, text } = add({ status: 7, canAddSession: 3 });
    fixture.detectChanges();
    expect(text()).toContain('تحققت اللجنة من النتائج الحسابية');
    c.form.patchValue({ heldAt: HELD, openedInOrder: false });
    c.save();
    expect(sent('POST', 'SupervisionTenderSessions/Create').request.body).toMatchObject({
      openedInOrder: false,
      pricesVerified: null,
    });
  });

  it('refuses a paper dated before its session', () => {
    const { c, http, fixture, text } = add({ status: 4, canAddSession: 1 });
    c.form.patchValue({ heldAt: `${TODAY}T00:00`, documentDate: '2026-12-10' });
    c.save();
    fixture.detectChanges();
    http.expectNone((r) => r.method === 'POST');
    expect(text()).toContain('تاريخ المحضر قبل انعقاد الجلسة');
  });

  it('offers to form the committee when none is in force', () => {
    const { button, c } = add({ status: 4, canAddSession: 1 }, 0);
    let asked = false;
    c.committeeNeeded.subscribe(() => (asked = true));
    button('تشكيل اللجنة')!.click();
    expect(asked).toBe(true);
  });

  it('recommends a priced finalist, first rank first', () => {
    const { c, sent } = add({
      status: 7,
      canAddSession: 3,
      bids: [
        bidSample({ id: 1, status: 2, price: 900, rank: 2 }),
        bidSample({ id: 2, status: 2, price: 800, rank: 1 }),
        bidSample({ id: 3, status: 3, price: null }),
      ],
    });
    expect(c.finalists().map((b) => b.id)).toEqual([2, 1]);
    c.form.patchValue({ heldAt: HELD, recommended: 2, isUnanimous: true });
    c.save();
    expect(sent('POST', 'SupervisionTenderSessions/Create').request.body).toMatchObject({
      recommendedBidId: 2,
      isUnanimous: true,
    });
  });

  it('recommends a failure only with its reason', () => {
    const { c, http, sent } = add({ status: 7, canAddSession: 3 });
    c.form.patchValue({ heldAt: HELD, recommended: c.failure });
    c.save();
    http.expectNone((r) => r.method === 'POST');
    c.form.patchValue({ summary: 'الأسعار فوق التقدير' });
    c.save();
    expect(sent('POST', 'SupervisionTenderSessions/Create').request.body).toMatchObject({
      recommendedBidId: null,
      summary: 'الأسعار فوق التقدير',
    });
  });

  it('opens a saved failure recommendation as it was written', () => {
    const { c } = open({ session: sessionSample({ phase: 3 }, { summary: 'عرض وحيد مرتفع' }) });
    expect(c.form.controls.recommended.value).toBe(c.failure);
    expect(c.form.dirty).toBe(false);
  });
});
