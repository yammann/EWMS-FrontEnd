/**
 * نماذج الصفحات الكاملة المفتوحة الآن (PageForm يسجّل نفسه). في ملف مستقل عن الموجّه: الحارس في الحزمة الأولى،
 * والموجّه يستورد ‎@angular/forms (نحو 78 kB) الذي لا يلزم قبل فتح أول نموذج.
 */
interface OpenPageForm {
  isDirty(): boolean;
}
const openForms = new Set<OpenPageForm>();

export const registerPageForm = (form: OpenPageForm) => {
  openForms.add(form);
  return () => openForms.delete(form);
};

/** هل في الصفحة نموذج كامل عُدِّل ولم يُحفظ؟ (الحارس يسأل قبل المغادرة) */
export const hasUnsavedPageForm = () => [...openForms].some((form) => form.isDirty());
