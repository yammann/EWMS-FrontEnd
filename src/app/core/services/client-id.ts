/**
 * معرّف هذا التبويب: يُرسل مع كل طلب للـ API (ترويسة X-Client-Id) ويعود في بث «تغيّرت البيانات»،
 * فيتجاهل التبويب التغيير الذي أحدثه هو (صفحته أعادت التحميل بعد الحفظ أصلاً). تبويب آخر للمستخدم نفسه يحدّث كغيره.
 * randomUUID لا يتوفر إلا في سياق آمن (https/localhost) — على عنوان شبكة داخلية بـ http نكتفي بمعرّف عشوائي.
 */
export const CLIENT_ID_HEADER = 'X-Client-Id';

export const CLIENT_ID: string =
  typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
