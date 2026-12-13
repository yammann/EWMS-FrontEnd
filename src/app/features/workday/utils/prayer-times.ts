/**
 * حساب مواقيت الصلاة محلياً دون إنترنت (الخادم على شبكة داخلية). الطريقة الفلكية المعروفة (معادلات PrayTimes):
 * موضع الشمس من التاريخ اليولياني ← الميل ومعادلة الزمن ← الظهر ثم الأوقات بزاوية الشمس تحت الأفق.
 * الناتج دقائق منذ منتصف الليل بتوقيت المؤسسة (utcOffsetMinutes)، بعد التعديل اليدوي بالدقائق لكل وقت.
 * الدقة ±1 دقيقة تقريباً؛ يُطابَق تقويم الأوقاف بحقول التعديل في إعدادات الدوام.
 */

export type PrayerKey = 'fajr' | 'sunrise' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';
export type PrayerDay = Record<PrayerKey, number>;

export interface PrayerCalcInput {
  latitude: number;
  longitude: number;
  utcOffsetMinutes: number;
  fajrAngle: number;
  /** زاوية العشاء، أو null حين يكون العشاء بعد المغرب بعدد دقائق ثابت */
  ishaAngle: number | null;
  ishaMinutesAfterMaghrib: number | null;
  /** 1 = الجمهور (ظل المثل)، 2 = الحنفي (ظل المثلين) */
  asrFactor: number;
  /** التعديل اليدوي بالدقائق لكل وقت */
  adjust?: Partial<PrayerDay>;
}

const RISE_SET_ANGLE = 0.833; // انكسار الضوء + نصف قطر قرص الشمس

const dtr = (d: number) => (d * Math.PI) / 180;
const rtd = (r: number) => (r * 180) / Math.PI;
const dsin = (d: number) => Math.sin(dtr(d));
const dcos = (d: number) => Math.cos(dtr(d));
const dtan = (d: number) => Math.tan(dtr(d));
const darcsin = (x: number) => rtd(Math.asin(x));
const darccos = (x: number) => rtd(Math.acos(Math.max(-1, Math.min(1, x))));
const darctan2 = (y: number, x: number) => rtd(Math.atan2(y, x));
const darccot = (x: number) => rtd(Math.atan(1 / x));
const fix = (a: number, b: number) => {
  const r = a - b * Math.floor(a / b);
  return r < 0 ? r + b : r;
};
const fixAngle = (a: number) => fix(a, 360);
const fixHour = (a: number) => fix(a, 24);

function julian(year: number, month: number, day: number): number {
  if (month <= 2) {
    year -= 1;
    month += 12;
  }
  const a = Math.floor(year / 100);
  const b = 2 - a + Math.floor(a / 4);
  return Math.floor(365.25 * (year + 4716)) + Math.floor(30.6001 * (month + 1)) + day + b - 1524.5;
}

function sunPosition(jd: number) {
  const d = jd - 2451545.0;
  const g = fixAngle(357.529 + 0.98560028 * d);
  const q = fixAngle(280.459 + 0.98564736 * d);
  const l = fixAngle(q + 1.915 * dsin(g) + 0.02 * dsin(2 * g));
  const e = 23.439 - 0.00000036 * d;
  const ra = darctan2(dcos(e) * dsin(l), dcos(l)) / 15;
  return { declination: darcsin(dsin(e) * dsin(l)), equation: q / 15 - fixHour(ra) };
}

/**
 * مواقيت يوم واحد. year/month/day = التاريخ بتوقيت المؤسسة (month من 1 إلى 12).
 * الوقت الذي لا يمكن حسابه (لا يحدث في سوريا) يُرجع NaN.
 */
export function computePrayerDay(
  year: number,
  month: number,
  day: number,
  input: PrayerCalcInput,
): PrayerDay {
  const lat = input.latitude;
  const jDate = julian(year, month, day) - input.longitude / (15 * 24);

  const midDay = (t: number) => fixHour(12 - sunPosition(jDate + t).equation);
  const sunAngleTime = (angle: number, t: number, ccw: boolean) => {
    const decl = sunPosition(jDate + t).declination;
    const noon = midDay(t);
    const h = darccos((-dsin(angle) - dsin(decl) * dsin(lat)) / (dcos(decl) * dcos(lat))) / 15;
    return noon + (ccw ? -h : h);
  };
  const asrTime = (factor: number, t: number) => {
    const decl = sunPosition(jDate + t).declination;
    const angle = -darccot(factor + dtan(Math.abs(lat - decl)));
    return sunAngleTime(angle, t, false);
  };

  // تقدير أولي بالساعات ثم تكرار واحد (يكفي لهذه الدقة)
  const portion = (h: number) => h / 24;
  const hours = {
    fajr: sunAngleTime(input.fajrAngle, portion(5), true),
    sunrise: sunAngleTime(RISE_SET_ANGLE, portion(6), true),
    dhuhr: midDay(portion(12)),
    asr: asrTime(input.asrFactor, portion(13)),
    maghrib: sunAngleTime(RISE_SET_ANGLE, portion(18), false),
    isha: input.ishaAngle != null ? sunAngleTime(input.ishaAngle, portion(18), false) : NaN,
  };

  const zone = input.utcOffsetMinutes / 60 - input.longitude / 15;
  const out = {} as PrayerDay;
  for (const key of Object.keys(hours) as PrayerKey[]) out[key] = (hours[key] + zone) * 60;
  if (input.ishaAngle == null) out.isha = out.maghrib + (input.ishaMinutesAfterMaghrib ?? 90);

  for (const key of Object.keys(out) as PrayerKey[]) {
    out[key] = Math.round(out[key]) + (input.adjust?.[key] ?? 0);
  }
  return out;
}

export const PRAYER_NAMES: Record<PrayerKey, string> = {
  fajr: 'الفجر',
  sunrise: 'الشروق',
  dhuhr: 'الظهر',
  asr: 'العصر',
  maghrib: 'المغرب',
  isha: 'العشاء',
};

/** الصلوات ذات الأذان والإقامة (الشروق للعرض فقط) */
export const PRAYERS: readonly Exclude<PrayerKey, 'sunrise'>[] = [
  'fajr',
  'dhuhr',
  'asr',
  'maghrib',
  'isha',
];
