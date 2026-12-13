import { IconName } from '@shared/ui/icon';

/*
 * رسائل الدوام ومواقيت الصلاة (2026-12-06): مطابقة لـ WorkdayEnums وWorkdayResponseDtos وWelcomeMessageResponseDto في الباك.
 * أرقام الـ enums محفوظة في قاعدة البيانات — لا تُعاد ترقيمها.
 */

export enum WorkdayPeriod {
  Login = 1,
  BeforeWork = 2,
  WorkStart = 3,
  Morning = 4,
  Midday = 5,
  BeforeEnd = 6,
  WorkEnd = 7,
  AfterWork = 8,
  Friday = 9,
  Holiday = 10,
}

export enum MessageCategory {
  Greeting = 1,
  Dhikr = 2,
  Hadith = 3,
  WorkTip = 4,
  Motivation = 5,
  Health = 6,
  Farewell = 7,
}

export enum MessageSeason {
  Any = 0,
  Ramadan = 1,
  NotRamadan = 2,
}

/** الباك يعرض طريقتين فقط (قرار المستخدم 2026-12-05) */
export enum PrayerCalcMethod {
  MuslimWorldLeague = 2,
  UmmAlQura = 4,
}
export enum AsrJuristicMethod {
  Standard = 1,
  Hanafi = 2,
}

export const PERIOD_LABELS: Record<WorkdayPeriod, string> = {
  [WorkdayPeriod.Login]: 'عند تسجيل الدخول',
  [WorkdayPeriod.BeforeWork]: 'قبل بداية الدوام',
  [WorkdayPeriod.WorkStart]: 'بداية الدوام',
  [WorkdayPeriod.Morning]: 'الضحى',
  [WorkdayPeriod.Midday]: 'منتصف الدوام',
  [WorkdayPeriod.BeforeEnd]: 'قبيل نهاية الدوام',
  [WorkdayPeriod.WorkEnd]: 'نهاية الدوام',
  [WorkdayPeriod.AfterWork]: 'بعد الدوام',
  [WorkdayPeriod.Friday]: 'يوم الجمعة',
  [WorkdayPeriod.Holiday]: 'العطلة الرسمية',
};

export const CATEGORY_LABELS: Record<MessageCategory, string> = {
  [MessageCategory.Greeting]: 'ترحيب',
  [MessageCategory.Dhikr]: 'ذكر ودعاء',
  [MessageCategory.Hadith]: 'آية وحديث',
  [MessageCategory.WorkTip]: 'نصيحة عمل',
  [MessageCategory.Motivation]: 'تحفيز',
  [MessageCategory.Health]: 'تذكير صحي',
  [MessageCategory.Farewell]: 'ختام الدوام',
};

export const CATEGORY_ICONS: Record<MessageCategory, IconName> = {
  [MessageCategory.Greeting]: 'sparkles',
  [MessageCategory.Dhikr]: 'moon',
  [MessageCategory.Hadith]: 'book',
  [MessageCategory.WorkTip]: 'lightbulb',
  [MessageCategory.Motivation]: 'star',
  [MessageCategory.Health]: 'droplet',
  [MessageCategory.Farewell]: 'sunset',
};

export const SEASON_LABELS: Record<MessageSeason, string> = {
  [MessageSeason.Any]: 'كل الأيام',
  [MessageSeason.Ramadan]: 'رمضان فقط',
  [MessageSeason.NotRamadan]: 'خارج رمضان',
};

/** أيام الأسبوع كقناع بتات: الأحد 1 … السبت 64؛ 0 = كل الأيام. الترتيب = ترتيب Date.getDay() */
export const WEEK_DAYS = [
  { bit: 1, label: 'الأحد', short: 'أحد' },
  { bit: 2, label: 'الإثنين', short: 'إثنين' },
  { bit: 4, label: 'الثلاثاء', short: 'ثلاثاء' },
  { bit: 8, label: 'الأربعاء', short: 'أربعاء' },
  { bit: 16, label: 'الخميس', short: 'خميس' },
  { bit: 32, label: 'الجمعة', short: 'جمعة' },
  { bit: 64, label: 'السبت', short: 'سبت' },
] as const;
export const ALL_DAYS_MASK = 127;

/** «الأحد، الخميس» أو «كل الأيام» */
export function daysLabel(mask: number): string {
  if (!mask || mask === ALL_DAYS_MASK) return 'كل الأيام';
  return WEEK_DAYS.filter((d) => mask & d.bit)
    .map((d) => d.label)
    .join('، ');
}

/** GET WelcomeMessages/Today — «{الاسم}» مستبدل مسبقاً */
export interface TodayMessage {
  id: number;
  period: WorkdayPeriod;
  category: MessageCategory;
  title: string;
  message: string;
  source: string | null;
}

export interface PrayerMethodParams {
  fajrAngle: number;
  ishaAngle: number | null;
  ishaMinutesAfterMaghrib: number | null;
  ishaMinutesAfterMaghribInRamadan: number | null;
}

/** الأوقات بصيغة "HH:mm:ss" (TimeOnly) والتواريخ "yyyy-MM-dd" (DateOnly) */
export interface WorkdaySettingsBody {
  workStart: string;
  workEnd: string;
  workDays: number;
  ramadanEnabled: boolean;
  ramadanStart: string | null;
  ramadanEnd: string | null;
  ramadanWorkStart: string | null;
  ramadanWorkEnd: string | null;
  city: string;
  latitude: number;
  longitude: number;
  utcOffsetMinutes: number;
  calcMethod: PrayerCalcMethod;
  asrMethod: AsrJuristicMethod;
  fajrAdjust: number;
  sunriseAdjust: number;
  dhuhrAdjust: number;
  asrAdjust: number;
  maghribAdjust: number;
  ishaAdjust: number;
  fajrIqamaMinutes: number;
  dhuhrIqamaMinutes: number;
  asrIqamaMinutes: number;
  maghribIqamaMinutes: number;
  ishaIqamaMinutes: number;
  prayerReminderMinutes: number;
  prayerRemindersEnabled: boolean;
  healthRemindersEnabled: boolean;
  healthReminderEveryMinutes: number;
  endOfDaySummaryEnabled: boolean;
}

export interface WorkdaySettings extends WorkdaySettingsBody {
  calcMethodName: string;
  calcMethodParams: PrayerMethodParams;
  asrMethodName: string;
  updatedAt: string | null;
  updatedByName: string | null;
}

export interface MyDay {
  date: string;
  isWorkDay: boolean;
  isRamadan: boolean;
  holiday: { name: string; endDate: string } | null;
  nextHoliday: { name: string; startDate: string; daysLeft: number } | null;
  returnedFromVacation: { vacationType: string; endDate: string; days: number } | null;
  tasks: {
    doneToday: number;
    inReview: number;
    open: number;
    dueTomorrow: number;
    overdue: number;
  };
}

/** "08:00:00" أو "08:00" → دقائق منذ منتصف الليل */
export function timeToMinutes(value: string | null | undefined): number | null {
  if (!value) return null;
  const m = /^(\d{1,2}):(\d{2})/.exec(value);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

/** دقائق → "HH:mm:ss" كما يقبلها TimeOnly في الباك */
export function minutesToTime(minutes: number): string {
  const h = Math.floor(minutes / 60) % 24;
  const m = Math.round(minutes % 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00`;
}
