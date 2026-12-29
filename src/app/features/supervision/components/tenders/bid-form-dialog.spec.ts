import { localDateTimeInput } from '@core/utils/format';
import { bidSample, tenderSample } from '../../testing/tender-samples';
import { supervisionTest } from '../../testing/supervision-testing';
import { BidFormDialog } from './bid-form-dialog';

const HOUR = 3_600_000;
const at = (hours: number) => localDateTimeInput(new Date(Date.now() + hours * HOUR));

describe('BidFormDialog', () => {
  function open(opens: number, closes: number, bid = {}) {
    const t = supervisionTest();
    const tender = tenderSample({
      status: 3,
      opensAt: `${at(opens)}:00`,
      closesAt: `${at(closes)}:00`,
    });
    return { ...t, ...t.create(BidFormDialog, { tender, ...bid }) };
  }

  it('starts from now while receiving is open, and registers the bid', () => {
    const { c, sent } = open(-48, 48);
    expect(c.form.controls.receivedAt.value).toBe(at(0));
    c.form.patchValue({ contractorId: 4, deliveredBy: ' مندوب ' });
    c.save();
    expect(sent('POST', 'SupervisionBids/Create').request.body).toMatchObject({
      tenderId: 5,
      contractorId: 4,
      deliveredBy: 'مندوب',
      notes: null,
      rowVersion: null,
    });
  });

  it('after the closing time asks when it really arrived, and refuses a late one', () => {
    const { c, http, sent, text, fixture } = open(-48, -2);
    expect(c.form.controls.receivedAt.value).toBe('');
    c.form.patchValue({ contractorId: 4, receivedAt: at(-1) });
    c.save();
    fixture.detectChanges();
    http.expectNone((r) => r.method === 'POST');
    expect(text()).toContain('بعد نهاية التقديم');
    c.form.patchValue({ receivedAt: at(-3) });
    c.save();
    sent('POST', 'SupervisionBids/Create');
  });

  it('edits the register line of a saved bid', () => {
    const { c, sent } = open(-48, 48, { bid: bidSample({ receivedAt: `${at(-5)}:00` }) });
    c.save();
    expect(sent('PUT', 'SupervisionBids/Update/21').request.body).toMatchObject({
      contractorId: 4,
      receivedAt: at(-5),
      rowVersion: 'b1',
    });
  });
});
