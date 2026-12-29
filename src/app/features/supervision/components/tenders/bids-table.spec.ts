import { bidSample } from '../../testing/tender-samples';
import { supervisionTest } from '../../testing/supervision-testing';
import { BidsTable } from './bids-table';

describe('BidsTable', () => {
  const heads = (el: HTMLElement) =>
    [...el.querySelectorAll('th')].map((th) => th.textContent!.trim()).filter(Boolean);

  it('keeps the register to receipt and guarantee until something is evaluated', () => {
    const { el } = supervisionTest().create(BidsTable, { bids: [bidSample()], register: true });
    expect(heads(el)).toEqual(['الرقم', 'المقاول', 'الاستلام', 'التأمين الأولي', 'الحالة']);
  });

  it('puts the first rank first, with its weighted result and its share of the secret price', () => {
    const { el, text } = supervisionTest().create(BidsTable, {
      currency: 1,
      bids: [
        bidSample({ id: 1, contractorName: 'شركة ألف', status: 3 }),
        bidSample({ id: 2, contractorName: 'شركة باء', price: 900, rank: 2 }),
        bidSample({
          id: 3,
          contractorName: 'شركة جيم',
          price: 950,
          rank: 1,
          technicalPercent: 90,
          financialPercent: 94.74,
          finalPercent: 92.84,
          percentOfSecret: 95,
        }),
      ],
    });
    expect(heads(el)).toEqual(['الرقم', 'المقاول', 'السعر', 'النتيجة', 'الترتيب', 'الحالة']);
    const names = [...el.querySelectorAll('tbody .number')].map((a) => a.textContent);
    expect(names).toEqual(['شركة جيم', 'شركة باء', 'شركة ألف']);
    expect(text()).toContain('من السعر السري');
    expect(text()).toContain('فني 90، مالي 94.74');
  });
});
