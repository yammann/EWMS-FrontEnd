import { supervisionTest } from '../../testing/supervision-testing';
import { BoqPanel } from './boq-panel';

const ITEMS = [
  {
    id: 1,
    sortOrder: 1,
    code: 'A1',
    section: 'حفريات',
    description: 'حفر',
    unit: 'م3',
    quantity: 100,
    estimatedUnitPrice: 5,
    estimatedTotal: 500,
    contractedQuantity: 120,
  },
  {
    id: 2,
    sortOrder: 2,
    code: 'B1',
    section: 'خرسانة',
    description: 'صب أساسات',
    unit: 'م3',
    quantity: 40,
    estimatedUnitPrice: 90,
    estimatedTotal: 3600,
    contractedQuantity: 0,
  },
];
const BOQ = {
  id: 12,
  projectId: 1,
  versionNumber: 2,
  isCurrent: true,
  currency: 1,
  sourceFileName: 'boq.xlsx',
  itemsCount: 2,
  estimatedTotal: 4100,
  pricesHidden: false,
  importedByName: 'سامر',
  importedAt: '2026-12-20T09:00:00',
  inUse: true,
  canDelete: false,
  items: [],
};

describe('BoqPanel', () => {
  function open(boq: object = {}, project: object = {}) {
    const t = supervisionTest();
    const view = t.create(BoqPanel, {
      project: { id: 1, code: 'P-1', canImportBoq: true, ...project },
    });
    t.answer('SupervisionBoqs/ByProject/1', [
      { ...BOQ, ...boq },
      { ...BOQ, id: 11, versionNumber: 1, isCurrent: false },
    ]);
    t.answer('SupervisionBoqs/Get/12', { ...BOQ, items: ITEMS, ...boq });
    view.fixture.detectChanges();
    return { ...t, ...view };
  }

  it('opens the current version, and colours what contracts took beyond the bill', () => {
    const { c, el, text } = open();
    expect(c.selectedId()).toBe(12);
    expect(text()).toContain('حفريات');
    expect(el.querySelector('td.late')!.textContent).toContain('20');
    expect(text()).toContain('السعر التقديري');
  });

  it('hides prices and does not offer copying them away', () => {
    const { text } = open({ pricesHidden: true, estimatedTotal: null });
    expect(text()).not.toContain('السعر التقديري');
    expect(text()).not.toContain('نسخة من البنود الحالية');
    expect(text()).toContain('إدخال يدوي');
  });

  it('reads another version when chosen', () => {
    const { c, http } = open();
    c.choose(11);
    http.expectOne('/api/SupervisionBoqs/Get/11');
  });

  it('finds items by description', () => {
    const { c, fixture, text } = open();
    c.search.set('اساسات');
    fixture.detectChanges();
    expect(text()).toContain('صب أساسات');
    expect(c.pager.total()).toBe(1);
  });

  it('offers no import on a closed project', () => {
    expect(open({}, { canImportBoq: false }).button('استيراد')).toBeUndefined();
  });
});
