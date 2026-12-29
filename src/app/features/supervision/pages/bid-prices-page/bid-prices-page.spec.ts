import { SupervisionBid, SupervisionTender } from '../../data-access/supervision.models';
import { bidSample, tenderSample } from '../../testing/tender-samples';
import { supervisionTest } from '../../testing/supervision-testing';
import { BidPricesPage } from './bid-prices-page';

const item = (boqItemId: number, quantity: number, unitPrice: number | null = null) => ({
  boqItemId,
  code: `E-${boqItemId}`,
  description: `بند ${boqItemId}`,
  unit: 'م',
  quantity,
  unitPrice,
  total: null,
});

describe('BidPricesPage', () => {
  function open(bid: Partial<SupervisionBid> = {}, tender: Partial<SupervisionTender> = {}) {
    const t = supervisionTest({ id: 21 });
    const view = t.create(BidPricesPage);
    const answer = (changes: Partial<SupervisionBid>) => {
      const saved = bidSample({
        canEnterPrice: true,
        prices: [item(1, 10), item(2, 2.5)],
        ...changes,
      });
      t.answer('SupervisionBids/Get/21', saved);
      t.answer(
        'SupervisionTenders/Get/5',
        tenderSample({ status: 7, currency: 1, bids: [saved], ...tender }),
      );
      view.fixture.detectChanges();
    };
    answer(bid);
    const prices = (...values: (number | null)[]) =>
      view.c.form.controls.items.controls.forEach((row, i) =>
        row.controls.unitPrice.setValue(values[i]),
      );
    const save = () => {
      view.c.save();
      view.fixture.detectChanges();
    };
    return { ...t, ...view, prices, save, reanswer: answer };
  }

  it('prices every item, and leaves the total to their sum', () => {
    const { prices, save, sent, c } = open();
    prices(12.5, 0);
    expect(c.totals()).toMatchObject({ priced: 2, items: 125, price: 125, differs: false });
    save();
    expect(sent('PUT', 'SupervisionBids/Price/21').request.body).toEqual({
      price: null,
      durationDays: null,
      offerNotes: null,
      items: [
        { boqItemId: 1, unitPrice: 12.5 },
        { boqItemId: 2, unitPrice: 0 },
      ],
      rowVersion: 'b1',
    });
  });

  it('shows the items left without a price instead of saving half of them', () => {
    const { prices, save, http, text, c } = open();
    prices(12.5, null);
    save();
    http.expectNone((r) => r.method === 'PUT');
    expect(text()).toContain('بنود بلا سعر: 1');
    expect(c.lines.rows().map((x) => x.group.controls.item.value.code)).toEqual(['E-2']);
  });

  it('takes one price for the whole work', () => {
    const { c, save, sent } = open({ prices: [] });
    save();
    expect(c.error()).toContain('اكتب سعر العرض');
    c.form.patchValue({ price: 900, durationDays: 60, offerNotes: ' دفعة مقدمة ' });
    save();
    expect(sent('PUT', 'SupervisionBids/Price/21').request.body).toMatchObject({
      price: 900,
      durationDays: 60,
      offerNotes: 'دفعة مقدمة',
      items: [],
    });
  });

  it('keeps a written total that differs from the items, and says so', () => {
    const { c, text } = open({
      price: 130,
      itemsTotal: 125,
      prices: [item(1, 10, 12.5), item(2, 2.5, 0)],
    });
    expect(c.form.controls.price.value).toBe(130);
    expect(c.form.dirty).toBe(false);
    expect(text()).toContain('لا يساوي مجموع البنود (125 $)');
  });

  it('warns before the first price in the tender only', () => {
    expect(open().text()).toContain('هذا أول سعر في العملية');
  });

  it('does not warn once another bid is priced', () => {
    const priced = open({}, { bids: [bidSample({ id: 22, price: 800 })] });
    expect(priced.text()).not.toContain('هذا أول سعر');
  });

  it('reads the prices again after an import', () => {
    const { c, reanswer } = open();
    c.imported({
      total: 2,
      valid: 2,
      amount: 100,
      dryRun: false,
      rows: [],
      boqId: null,
      versionNumber: null,
    });
    reanswer({ price: 100, itemsTotal: 100, prices: [item(1, 10, 10), item(2, 2.5, 0)] });
    expect(c.totals().price).toBe(100);
    expect(c.form.controls.price.value).toBeNull();
  });
});
