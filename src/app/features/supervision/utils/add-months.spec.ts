import { addMonths } from './add-months';

describe('addMonths', () => {
  it('اليوم نفسه بعد الأشهر، وآخر الشهر حين لا يكون فيه', () => {
    expect(addMonths('2026-12-20', 12)).toBe('2027-12-20');
    expect(addMonths('2026-10-31', 4)).toBe('2027-02-28');
    expect(addMonths('2027-08-31', 6)).toBe('2028-02-29');
    expect(addMonths('2026-12-20', 0)).toBe('2026-12-20');
  });
});
