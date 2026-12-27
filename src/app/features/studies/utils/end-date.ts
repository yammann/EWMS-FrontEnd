/** مشروع أو مرحلة أو مهمة: نهايته المخططة وعلم تعديلها بسبب (canChangeEndDate) */
interface Dated {
  plannedEndDate: string | null;
  canChangeEndDate?: boolean;
}

/**
 * تاريخ نهاية محدد لا يُغيَّر من نموذج التعديل: كل تغيير بسبب من نافذة «تعديل النهاية» فيُحفظ في «تعديلات المدة» (2026-12-20).
 * ما لا تاريخ له يُحدَّد من النموذج أول مرة، وخادم أقدم لا يرسل العلم فيبقى الحقل مفتوحاً.
 */
export function endDateLocked(x: Dated | null | undefined): boolean {
  return !!x?.plannedEndDate && x.canChangeEndDate !== undefined;
}

export function endDateLockHint(x: Dated | null | undefined): string {
  return x?.canChangeEndDate
    ? 'تُعدَّل بسبب من زر «تعديل النهاية».'
    : 'لا تُعدَّل من هنا: تعديل النهاية يحتاج سبباً وصلاحيته.';
}
