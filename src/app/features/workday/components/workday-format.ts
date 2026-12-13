/** تنسيق مشترك لرفيق الدوام: أرقام مشرقية كساعة القائمة الجانبية */
const LOCALE = 'ar-SY';
const digits = new Intl.NumberFormat(LOCALE, { useGrouping: false });
const two = new Intl.NumberFormat(LOCALE, { minimumIntegerDigits: 2, useGrouping: false });
const gregorian = new Intl.DateTimeFormat(LOCALE, {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  timeZone: 'UTC',
});
const hijri = (() => {
  try {
    return new Intl.DateTimeFormat(`${LOCALE}-u-ca-islamic-umalqura`, {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    });
  } catch {
    return null;
  }
})();

export const formatDigits = (n: number) => digits.format(n);
export const formatTwo = (n: number) => two.format(n);

/** دقائق منذ منتصف الليل → «١٢:٢٦ م» */
export function arabicClock(minutes: number | null): string {
  if (minutes == null || !Number.isFinite(minutes)) return '—';
  const m = ((Math.round(minutes) % 1440) + 1440) % 1440;
  const h = Math.floor(m / 60);
  return `${digits.format(h % 12 || 12)}:${two.format(m % 60)} ${h < 12 ? 'ص' : 'م'}`;
}

/** الوقت الباقي: «٨ د» أو «٣ س ٣٥ د» */
export function arabicAfter(minutes: number): string {
  const m = Math.max(0, Math.ceil(minutes));
  if (m < 60) return `${digits.format(m)} د`;
  const rest = m % 60;
  return rest
    ? `${digits.format(Math.floor(m / 60))} س ${digits.format(rest)} د`
    : `${digits.format(m / 60)} س`;
}

/** orgNow بحقول UTC = التاريخ المحلي للمؤسسة */
export function dateLine(d: Date) {
  const h = hijri?.format(d).replace(/\s*هـ$/, '');
  return { greg: gregorian.format(d), hijri: h ? `${h} هـ` : '' };
}
