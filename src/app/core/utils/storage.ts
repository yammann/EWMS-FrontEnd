/**
 * تخزين المتصفح بأمان: localStorage قد يرمي (وضع التصفح الخاص، تخزين محظور أو ممتلئ). عندها لا يُحفظ شيء
 * ويبقى الاختيار للجلسة الحالية، ولا تتعطل الصفحة. كل قراءة وكتابة لـ localStorage تمر من هنا.
 */
export function readStored(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeStored(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* التخزين غير متاح: يبقى للجلسة الحالية */
  }
}

export function removeStored(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    /* التخزين غير متاح */
  }
}

/** قيمة JSON محفوظة، أو null إن غابت أو تلفت. شكلها غير مضمون: يتحقق منه المستدعي */
export function readJson(key: string): unknown {
  const raw = readStored(key);
  if (raw == null) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function writeJson(key: string, value: unknown): void {
  writeStored(key, JSON.stringify(value));
}

/** خيار محفوظ من قائمة معروفة (مثل عرض «لوحة/تقويم»)؛ أي قيمة أخرى تعيد الافتراضي */
export function readChoice<T extends string>(key: string, choices: readonly T[], fallback: T): T {
  const value = readStored(key);
  return choices.find((c) => c === value) ?? fallback;
}
