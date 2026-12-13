import { WorkdayPeriod } from '../data-access/workday.models';
import { computePrayerDay } from './prayer-times';
import { currentPeriod, nextPrayer, prayerPhase, seededShuffle } from './workday-timeline';

const h = (hh: number, mm = 0) => hh * 60 + mm;
const day = {
  workStart: h(8),
  workEnd: h(15, 30),
  dhuhr: h(12, 26),
  isWorkDay: true,
  isHoliday: false,
  isFriday: false,
};

describe('currentPeriod (فترة اليوم)', () => {
  it('walks through the work day', () => {
    expect(currentPeriod({ ...day, now: h(7, 30) })).toBe(WorkdayPeriod.BeforeWork);
    expect(currentPeriod({ ...day, now: h(8, 10) })).toBe(WorkdayPeriod.WorkStart);
    expect(currentPeriod({ ...day, now: h(10) })).toBe(WorkdayPeriod.Morning);
    expect(currentPeriod({ ...day, now: h(13) })).toBe(WorkdayPeriod.Midday);
    expect(currentPeriod({ ...day, now: h(15, 5) })).toBe(WorkdayPeriod.BeforeEnd);
    expect(currentPeriod({ ...day, now: h(15, 40) })).toBe(WorkdayPeriod.WorkEnd);
    expect(currentPeriod({ ...day, now: h(16, 30) })).toBe(WorkdayPeriod.AfterWork);
  });

  it('uses Holiday, Friday and AfterWork on days off', () => {
    expect(currentPeriod({ ...day, now: h(10), isHoliday: true })).toBe(WorkdayPeriod.Holiday);
    expect(currentPeriod({ ...day, now: h(10), isWorkDay: false, isFriday: true })).toBe(
      WorkdayPeriod.Friday,
    );
    expect(currentPeriod({ ...day, now: h(10), isWorkDay: false })).toBe(WorkdayPeriod.AfterWork);
  });
});

describe('prayerPhase (مراحل الصلاة)', () => {
  const times = {
    fajr: h(5, 57),
    sunrise: h(7, 25),
    dhuhr: h(12, 26),
    asr: h(15, 8),
    maghrib: h(17, 27),
    isha: h(18, 50),
  };
  const iqama = { fajr: 20, dhuhr: 15, asr: 10, maghrib: 5, isha: 10 };

  it('reminds, announces the adhan, counts down to the iqama, then shows the iqama', () => {
    expect(prayerPhase(h(12, 5), times, iqama, 15)).toBeNull();
    expect(prayerPhase(h(12, 12), times, iqama, 15)).toEqual(
      expect.objectContaining({ prayer: 'dhuhr', kind: 'soon', target: h(12, 26) }),
    );
    expect(prayerPhase(h(12, 26), times, iqama, 15)?.kind).toBe('adhan');
    expect(prayerPhase(h(12, 30), times, iqama, 15)).toEqual(
      expect.objectContaining({ kind: 'iqama-wait', target: h(12, 41) }),
    );
    expect(prayerPhase(h(12, 42), times, iqama, 15)?.kind).toBe('iqama');
    expect(prayerPhase(h(12, 55), times, iqama, 15)).toBeNull();
  });

  it('skips disabled prayers', () => {
    expect(prayerPhase(h(12, 30), times, iqama, 15, (p) => p !== 'dhuhr')).toBeNull();
  });

  it('finds the next prayer', () => {
    expect(nextPrayer(h(13), times)).toEqual({ prayer: 'asr', at: h(15, 8) });
    expect(nextPrayer(h(20), times)).toBeNull();
  });
});

describe('computePrayerDay (حساب المواقيت)', () => {
  it('matches Damascus times (UTC+3, Muslim World League) within a couple of minutes', () => {
    const t = computePrayerDay(2026, 12, 6, {
      latitude: 33.5138,
      longitude: 36.2765,
      utcOffsetMinutes: 180,
      fajrAngle: 18,
      ishaAngle: 17,
      ishaMinutesAfterMaghrib: null,
      asrFactor: 1,
    });
    expect(Math.abs(t.dhuhr - h(12, 26))).toBeLessThanOrEqual(2);
    expect(t.fajr).toBeLessThan(t.sunrise);
    expect(t.asr).toBeGreaterThan(t.dhuhr);
    expect(t.maghrib).toBeGreaterThan(t.asr);
    expect(t.isha).toBeGreaterThan(t.maghrib);
  });

  it('applies the manual adjustment and the fixed isha interval', () => {
    const base = {
      latitude: 33.5,
      longitude: 36.3,
      utcOffsetMinutes: 180,
      fajrAngle: 18.5,
      ishaAngle: null,
      ishaMinutesAfterMaghrib: 90,
      asrFactor: 1,
    };
    const plain = computePrayerDay(2026, 3, 1, base);
    const moved = computePrayerDay(2026, 3, 1, { ...base, adjust: { dhuhr: 3 } });
    expect(moved.dhuhr - plain.dhuhr).toBe(3);
    expect(plain.isha - plain.maghrib).toBe(90);
  });
});

describe('seededShuffle', () => {
  it('is stable for the same seed and keeps every item', () => {
    const items = [1, 2, 3, 4, 5, 6];
    expect(seededShuffle(items, 'a')).toEqual(seededShuffle(items, 'a'));
    expect([...seededShuffle(items, 'b')].sort()).toEqual(items);
  });
});
