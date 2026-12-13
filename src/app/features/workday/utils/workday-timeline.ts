import { WorkdayPeriod } from '../data-access/workday.models';
import { PRAYERS, PrayerDay, PrayerKey } from './prayer-times';

/*
 * منطق الوقت الصرف (بلا Angular): فترة اليوم، ومرحلة الصلاة الحالية، والصلاة القادمة.
 * كل الأوقات دقائق منذ منتصف الليل بتوقيت المؤسسة (يجوز الكسر للثواني).
 */

/** أول ساعة من الدوام = «بداية الدوام»، وآخر نصف ساعة = «قبيل النهاية»، ونصف ساعة بعده = «نهاية الدوام» */
export const WORK_START_WINDOW = 60;
export const BEFORE_END_WINDOW = 30;
export const WORK_END_WINDOW = 30;

export interface PeriodContext {
  now: number;
  workStart: number;
  workEnd: number;
  dhuhr: number;
  isWorkDay: boolean;
  isHoliday: boolean;
  isFriday: boolean;
}

export function currentPeriod(c: PeriodContext): WorkdayPeriod {
  if (c.isHoliday) return WorkdayPeriod.Holiday;
  if (!c.isWorkDay) return c.isFriday ? WorkdayPeriod.Friday : WorkdayPeriod.AfterWork;
  if (c.now < c.workStart) return WorkdayPeriod.BeforeWork;
  if (c.now >= c.workEnd + WORK_END_WINDOW) return WorkdayPeriod.AfterWork;
  if (c.now >= c.workEnd) return WorkdayPeriod.WorkEnd;
  if (c.now >= c.workEnd - BEFORE_END_WINDOW) return WorkdayPeriod.BeforeEnd;
  if (c.now < Math.min(c.workStart + WORK_START_WINDOW, c.workEnd - BEFORE_END_WINDOW))
    return WorkdayPeriod.WorkStart;
  return c.now < c.dhuhr ? WorkdayPeriod.Morning : WorkdayPeriod.Midday;
}

export type PrayerPhaseKind = 'soon' | 'adhan' | 'iqama-wait' | 'iqama';

export interface PrayerPhase {
  prayer: Exclude<PrayerKey, 'sunrise'>;
  kind: PrayerPhaseKind;
  adhan: number;
  iqama: number;
  /** الوقت الذي يعدّ إليه العدّاد (الأذان أو الإقامة) */
  target: number;
  /** بداية المرحلة، لنسبة التقدّم */
  from: number;
}

/** مدة لحظة «حان الآن موعد الأذان» قبل أن يبدأ عدّاد الإقامة */
export const ADHAN_MOMENT = 2;
/** مدة «أُقيمت الصلاة» بعد الإقامة */
export const IQAMA_MOMENT = 8;

/**
 * المرحلة الحالية إن كنا داخل نافذة صلاة: قبل الأذان بـ reminder دقيقة ← لحظة الأذان ← عدّاد الإقامة ← أُقيمت الصلاة.
 * enabled يحدد الصلوات المعنية (مثلاً المعطّلة من المستخدم).
 */
export function prayerPhase(
  now: number,
  times: PrayerDay,
  iqamaMinutes: Record<string, number>,
  reminder: number,
  enabled: (p: PrayerKey) => boolean = () => true,
): PrayerPhase | null {
  for (const prayer of PRAYERS) {
    if (!enabled(prayer)) continue;
    const adhan = times[prayer];
    if (!Number.isFinite(adhan)) continue;
    const iqama = adhan + Math.max(0, iqamaMinutes[prayer] ?? 0);
    const base = { prayer, adhan, iqama };
    if (reminder > 0 && now >= adhan - reminder && now < adhan)
      return { ...base, kind: 'soon', target: adhan, from: adhan - reminder };
    if (now >= adhan && now < iqama) {
      return now < adhan + Math.min(ADHAN_MOMENT, iqama - adhan)
        ? { ...base, kind: 'adhan', target: iqama, from: adhan }
        : { ...base, kind: 'iqama-wait', target: iqama, from: adhan };
    }
    if (now >= iqama && now < iqama + IQAMA_MOMENT)
      return { ...base, kind: 'iqama', target: iqama + IQAMA_MOMENT, from: iqama };
  }
  return null;
}

/** أول صلاة لم يحن أذانها بعد اليوم، أو null بعد العشاء (القادمة فجر الغد) */
export function nextPrayer(
  now: number,
  times: PrayerDay,
): { prayer: Exclude<PrayerKey, 'sunrise'>; at: number } | null {
  for (const prayer of PRAYERS) if (times[prayer] > now) return { prayer, at: times[prayer] };
  return null;
}

/**
 * ترتيب ثابت ليوم وفترة (نفس الترتيب طوال الفترة، ويختلف من يوم لآخر): خلط Fisher–Yates ببذرة.
 */
export function seededShuffle<T>(items: readonly T[], seed: string): T[] {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const rand = () => {
    h ^= h << 13;
    h ^= h >>> 17;
    h ^= h << 5;
    return ((h >>> 0) % 100000) / 100000;
  };
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
