import { supervisionTest } from '../../testing/supervision-testing';
import { BoqEntryPage } from './boq-entry-page';

const item = (n: number, extra: object = {}) => ({
  id: n,
  code: `A${n}`,
  section: null,
  description: `بند ${n}`,
  unit: 'م',
  quantity: 2,
  estimatedUnitPrice: 1.5,
  ...extra,
});

describe('BoqEntryPage', () => {
  function open(items: object[] | null = null) {
    const t = supervisionTest({ id: 7, query: items ? { from: '12' } : {} });
    const view = t.create(BoqEntryPage);
    if (items) t.answer('SupervisionBoqs/Get/12', { id: 12, currency: 2, items });
    view.fixture.detectChanges();
    return { ...t, ...view };
  }

  it('starts from the items of a version and saves them as a new one', () => {
    const { c, sent } = open([item(1), item(2)]);
    expect(c.total()).toBe(6);
    c.save();
    const { currency, items } = sent('POST', 'SupervisionBoqs/Create/7').request.body;
    expect(currency).toBe(2);
    expect(items[1]).toEqual({
      code: 'A2',
      section: null,
      description: 'بند 2',
      unit: 'م',
      quantity: 2,
      estimatedUnitPrice: 1.5,
    });
  });

  it('opens the page of the first bad item instead of sending', () => {
    const items = Array.from({ length: 60 }, (_, i) => item(i + 1));
    items[54] = item(55, { quantity: 1.2345 });
    const { c, http, fixture, text } = open(items);
    c.save();
    fixture.detectChanges();
    http.expectNone((r) => r.method === 'POST');
    expect(c.items.page()).toBe(2);
    expect(text()).toContain('أكمل البند 55 قبل الحفظ');
  });

  it('refuses an empty bill', () => {
    const { c, http } = open();
    c.items.remove(0);
    c.save();
    http.expectNone((r) => r.method === 'POST');
    expect(c.error()).toContain('بنداً واحداً على الأقل');
  });
});
