import { daysRemaining, periods } from './periods';

describe('indicator periods', () => {
  const ranges = (today: Date) => periods(today).map((p) => `${p.from} ${p.to}`);

  it('takes whole months, as the server does when no period is sent', () => {
    expect(ranges(new Date(2026, 11, 29))).toEqual([
      '2026-12-01 2026-12-31',
      '2026-11-01 2026-11-30',
      '2026-10-01 2026-12-31',
      '2026-01-01 2026-12-31',
    ]);
  });

  it('crosses the year, and knows the length of February', () => {
    expect(ranges(new Date(2028, 0, 5))[1]).toBe('2027-12-01 2027-12-31');
    expect(ranges(new Date(2028, 1, 29))[0]).toBe('2028-02-01 2028-02-29');
  });

  it('counts the days left after today', () => {
    const today = new Date(2026, 11, 29, 23, 30);
    expect(daysRemaining('2026-12-31T00:00:00', today)).toBe(2);
    expect(daysRemaining('2026-12-29', today)).toBe(0);
    expect(daysRemaining('2026-11-30', today)).toBe(0);
  });
});
