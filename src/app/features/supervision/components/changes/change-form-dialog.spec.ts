import { SupervisionChangeForm } from '../../data-access/supervision.models';
import { supervisionTest } from '../../testing/supervision-testing';
import { ChangeFormDialog } from './change-form-dialog';

const contract = { id: 12, number: '15', title: 'الأعمال المدنية', status: 5 };
const limit = {
  limitPercent: 25,
  limitValue: 2_500,
  increases: 0,
  increasePercent: 0,
  decreases: 0,
  decreasePercent: 0,
  isNear: false,
  isOver: false,
};
const data = (over: Partial<SupervisionChangeForm> = {}) => ({
  contractId: 12,
  number: '15',
  title: 'الأعمال المدنية',
  currency: 1,
  currencyName: 'دولار',
  value: 10_000,
  currentValue: 10_000,
  durationDays: 90,
  currentDurationDays: 90,
  plannedEndDate: '2027-03-01T00:00:00',
  justifiedDays: 0,
  limit,
  isLumpSum: false,
  onlyJustifiedDays: false,
  items: [
    { id: 1, code: 'A-1', description: 'حفر', unit: 'م3', currentQuantity: 100, unitPrice: 10 },
    { id: 2, code: 'A-2', description: 'ردم', unit: 'م3', currentQuantity: 50, unitPrice: 8 },
  ],
  boqItems: [],
  boqCurrencyName: null,
  ...over,
});
const FORM = 'SupervisionContractChanges/Form/12';
const PREVIEW = 'SupervisionContractChanges/Preview';

describe('ChangeFormDialog', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('لا معاينة قبل أثر مكتوب، ثم تُرسل البنود المغيَّرة وحدها', () => {
    const t = supervisionTest();
    const { c } = t.create(ChangeFormDialog, { contract });
    t.answer(FORM, data());
    vi.advanceTimersByTime(500);
    t.http.expectNone((r) => r.url.includes(PREVIEW));

    c.form.controls.items.at(1).setValue(-5);
    c.form.patchValue({ effect: 'extend', days: 10 });
    vi.advanceTimersByTime(500);
    const { body } = t.sent('POST', PREVIEW).request;
    expect(body).toMatchObject({
      contractId: 12,
      lines: [{ contractItemId: 2, quantityChange: -5 }],
      extensionDays: 10,
      justifiedDays: 0,
      valueChange: null,
    });
  });

  it('التمديد والأيام المبررة خيار واحد، وعقد بلا بنود يُكتب مبلغه', () => {
    const t = supervisionTest();
    const { c } = t.create(ChangeFormDialog, { contract });
    t.answer(FORM, data({ isLumpSum: true, items: [] }));
    c.form.patchValue({ effect: 'justify', days: 7, valueChange: -300 });
    vi.advanceTimersByTime(500);
    expect(t.sent('POST', PREVIEW).request.body).toMatchObject({
      lines: [],
      valueChange: -300,
      extensionDays: 0,
      justifiedDays: 7,
    });
  });

  it('عقد مفسوخ: الأيام المبررة وحدها', () => {
    const t = supervisionTest();
    const { c, text, fixture } = t.create(ChangeFormDialog, { contract });
    t.answer(FORM, data({ onlyJustifiedDays: true }));
    fixture.detectChanges();
    expect(c.form.controls.effect.value).toBe('justify');
    expect(text()).toContain('العقد مفسوخ');
    expect(text()).not.toContain('الكمية الآن');
  });
});
