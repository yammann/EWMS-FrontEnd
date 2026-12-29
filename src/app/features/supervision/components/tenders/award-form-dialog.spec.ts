import { localDateInput } from '@core/utils/format';
import { supervisionTest } from '../../testing/supervision-testing';
import {
  awardSample,
  bidSample,
  paperSample,
  sessionSample,
  tenderSample,
} from '../../testing/tender-samples';
import { AwardFormDialog } from './award-form-dialog';

const TENDER = tenderSample({
  status: 7,
  papers: [paperSample(62, { phase: 3 })],
  bids: [
    bidSample({ id: 1, contractorName: 'شركة ألف', status: 2, price: 900, rank: 2 }),
    bidSample({ id: 2, contractorName: 'شركة باء', status: 2, price: 800, rank: 1 }),
    bidSample({ id: 3, contractorName: 'شركة جيم', status: 3 }),
  ],
});
const SESSION = sessionSample({
  phase: 3,
  heldAt: '2026-12-10T10:00:00',
  recommendedBidId: 2,
  recommendedName: 'شركة باء',
});

describe('AwardFormDialog', () => {
  function add(bids = TENDER.bids) {
    const t = supervisionTest();
    const view = t.create(AwardFormDialog, { tender: { ...TENDER, bids } });
    t.answer('SupervisionTenderSessions/Get/62', SESSION);
    view.fixture.detectChanges();
    return { ...t, ...view };
  }

  it('starts from what the committee recommended, at the price and duration offered', () => {
    const { c, sent } = add();
    expect(c.form.getRawValue()).toMatchObject({ bidId: 2, value: null });
    c.save();
    expect(sent('POST', 'SupervisionTenderAwards/Create').request.body).toEqual({
      tenderId: 5,
      paperNumber: null,
      documentDate: localDateInput(),
      summary: null,
      bidId: 2,
      reserveBidId: null,
      value: null,
      durationDays: null,
      rowVersion: null,
    });
  });

  it('asks why when the winner is not the recommended one', () => {
    const { c, sent, http, fixture, text } = add();
    c.form.controls.bidId.setValue(1);
    c.save();
    fixture.detectChanges();
    http.expectNone((r) => r.method === 'POST');
    expect(text()).toContain('سبب اختيار غير الموصى به');
    c.form.controls.summary.setValue('خبرة أوسع');
    c.save();
    expect(sent('POST', 'SupervisionTenderAwards/Create').request.body).toMatchObject({
      bidId: 1,
      summary: 'خبرة أوسع',
    });
  });

  it('says so when the recommended bid is out of the race', () => {
    const { c, text } = add(TENDER.bids.filter((b) => b.id !== 2));
    expect(c.form.controls.bidId.value).toBe(0);
    expect(text()).toContain('وخرج عرضه من المنافسة.');
  });

  it('refuses a value above the offer, and a reserve that is the winner', () => {
    const { c, http, fixture, text } = add();
    c.form.controls.reserveBidId.setValue(1);
    c.form.patchValue({ value: 850 });
    c.save();
    fixture.detectChanges();
    http.expectNone((r) => r.method === 'POST');
    expect(text()).toContain('أكبر من سعر العرض (800 $)');
    c.form.controls.bidId.setValue(1);
    expect(c.form.controls.reserveBidId.value).toBe(0);
  });

  it('opens a saved letter with its negotiated value', () => {
    const t = supervisionTest();
    const { c } = t.create(AwardFormDialog, {
      award: awardSample({ value: 750, reserveBidId: 1 }),
    });
    t.answer('SupervisionTenders/Get/5', TENDER);
    t.answer('SupervisionTenderSessions/Get/62', SESSION);
    expect(c.form.getRawValue()).toMatchObject({ bidId: 2, reserveBidId: 1, value: 750 });
    expect(c.form.dirty).toBe(false);
  });
});
