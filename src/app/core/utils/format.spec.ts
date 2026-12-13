import {
  AR_MONTHS,
  AR_WEEKDAYS,
  DAY_MS,
  dayText,
  localDateInput,
  money,
  qty,
  utcDate,
} from './format';

describe('format helpers', () => {
  it('utcDate appends Z only when the value has no timezone', () => {
    expect(utcDate('2026-10-08T10:00:00')?.toISOString()).toBe('2026-10-08T10:00:00.000Z');
    expect(utcDate('2026-10-08T10:00:00+03:00')?.toISOString()).toBe('2026-10-08T07:00:00.000Z');
    expect(utcDate('2026-10-08T10:00:00Z')?.toISOString()).toBe('2026-10-08T10:00:00.000Z');
    expect(utcDate(undefined)).toBeNull();
  });
  it('money and qty keep at most two decimals', () => {
    expect(money(1234.567)).toBe('1,234.57 ل.س');
    expect(money(undefined)).toBe('—');
    expect(qty(3)).toBe('3');
    expect(qty(2.5)).toBe('2.5');
  });
  it('localDateInput uses the local calendar day, zero-padded', () => {
    expect(localDateInput(new Date(2026, 0, 5, 23, 30))).toBe('2026-01-05');
  });
  it('dayText shows the server date as yyyy/MM/dd without timezone shifts', () => {
    expect(dayText('2026-12-01T23:30:00')).toBe('2026/12/01');
    expect(dayText('2026-03-09')).toBe('2026/03/09');
    expect(dayText(null)).toBe('—');
    expect(dayText('', '')).toBe('');
  });
  it('calendar names follow Date indexes (January first, Sunday first)', () => {
    expect(AR_MONTHS).toHaveLength(12);
    expect(AR_MONTHS[0]).toBe('كانون الثاني');
    expect(AR_MONTHS[11]).toBe('كانون الأول');
    expect(AR_WEEKDAYS[new Date(2026, 11, 13).getDay()]).toBe('أحد');
    expect(DAY_MS).toBe(24 * 60 * 60 * 1000);
  });
});
