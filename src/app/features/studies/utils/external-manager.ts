import { AbstractControl, ValidationErrors } from '@angular/forms';
import { optional } from './form-rows';

/**
 * مدير المشروع من جهة خارجية (2026-12-12، الحل المختلط): نص للعرض والطباعة فقط.
 * لا يمنح رؤية ولا صلاحية ولا يتلقى إشعارات؛ المدير المسؤول داخل النظام يبقى managerUserId / projectManagerUserId.
 * أمر البدء يحمله، والمشروع ينسخه عند إنشائه ثم يُعدَّل من نموذج المشروع.
 */
export interface ExternalManager {
  externalManagerName?: string | null;
  externalManagerParty?: string | null;
}

export const EXTERNAL_MANAGER_LABEL = 'مدير المشروع من الجهة الخارجية';
export const EXTERNAL_MANAGER_HINT = 'للعرض والطباعة فقط: لا يدخل النظام ولا تصله الإشعارات، ويبقى «مدير المشروع» المسؤول داخل النظام.';

/** «الاسم — الجهة»، أو فارغ إن لم يُكتب اسم */
export function externalManagerText(value: ExternalManager | null | undefined): string {
  const name = value?.externalManagerName?.trim();
  if (!name) return '';
  const party = value?.externalManagerParty?.trim();
  return party ? `${name} — ${party}` : name;
}

/** قيمة الإرسال: الجهة بلا اسم لا تُحفظ (يمنعها externalPartyNeedsName قبل الإرسال) */
export function externalManagerValue(v: { externalManagerName: string; externalManagerParty: string }): Required<ExternalManager> {
  const name = optional(v.externalManagerName);
  return { externalManagerName: name, externalManagerParty: name ? optional(v.externalManagerParty) : null };
}

/** تحقق على مستوى النموذج: الجهة تحتاج اسماً */
export const externalPartyNeedsName = (g: AbstractControl): ValidationErrors | null => {
  const { externalManagerName, externalManagerParty } = g.getRawValue() as { externalManagerName?: string; externalManagerParty?: string };
  return externalManagerParty?.trim() && !externalManagerName?.trim() ? { externalParty: true } : null;
};
