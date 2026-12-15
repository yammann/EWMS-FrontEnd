/** فرع الدراسات المركزية — القوائم (من studies.models.ts؛ التعليق الشارح للنسخة هناك) */

/** نوع مرفق أو اختصاص هندسي أو جهة مستفيدة */
export interface StudyLookup {
  id: number;
  name: string;
  isActive: boolean;
  code?: string | null;
}
export interface StudyLookupInput {
  name: string;
  isActive: boolean;
  code?: string | null;
}

/** جهة فرعية تتبع جهة مستفيدة رئيسية؛ inUse = مختارة في طلبات: لا تُحذف ولا تنتقل إلى جهة رئيسية أخرى (تُعطَّل) */
export interface StudySubBeneficiary {
  id: number;
  mainBeneficiaryId: number;
  mainBeneficiaryName: string;
  mainBeneficiaryCode: string | null;
  name: string;
  isActive: boolean;
  inUse: boolean;
}
export interface StudySubBeneficiaryInput {
  mainBeneficiaryId: number;
  name: string;
  isActive: boolean;
}

/** فرع دراسة (المركزية أو فرع جغرافي) تحت فرع الدراسات في النظام؛ track: 1 دورة كاملة، 2 تنسيق ومتابعة */
export interface StudyBranch {
  id: number;
  branchId: number;
  branchName: string;
  code: number;
  name: string;
  track: number;
  trackName: string;
  isActive: boolean;
  inUse: boolean;
  rowVersion: string;
}

export interface StudyBranchInput {
  /** لنظرة المؤسسة عند الإنشاء فقط */
  branchId?: number | null;
  code: number;
  name: string;
  track: number;
  isActive: boolean;
}

/**
 * رئيس قسم التنسيق والارتباط: منسق مشروع الفرع الجغرافي.
 * departmentId = قسم التنسيق والارتباط، به تُصفّى قائمة «القسم المتابع» في تكليف الفرع الجغرافي (لا بالاسم).
 */
export interface CoordinationHead {
  id: number;
  fullName: string;
  departmentId: number | null;
  departmentName: string | null;
  jobTitle: string | null;
}
