/** فرع الدراسات المركزية — القوائم (من studies.models.ts؛ التعليق الشارح للنسخة هناك) */
import { StudyLinkedDocument } from './enums.models';

/** نوع مرفق أو اختصاص هندسي أو جهة مستفيدة */
export interface StudyLookup { id: number; name: string; isActive: boolean; code?: string | null; }
export interface StudyLookupInput { name: string; isActive: boolean; code?: string | null; }

/** فرع دراسة (المركزية أو فرع جغرافي) تحت فرع الدراسات في النظام؛ track: 1 دورة كاملة، 2 تنسيق ومتابعة */
export interface StudyBranch {
  id: number; branchId: number; branchName: string; code: number; name: string;
  track: number; trackName: string; isActive: boolean; inUse: boolean; rowVersion: string;
}

export interface StudyBranchInput {
  /** لنظرة المؤسسة عند الإنشاء فقط */
  branchId?: number | null;
  code: number; name: string; track: number; isActive: boolean;
}

/** رئيس قسم التنسيق والارتباط: مدير مشروع الفرع الجغرافي */
export interface CoordinationHead { id: number; fullName: string; departmentName: string | null; jobTitle: string | null; }

export interface StudyStageType {
  /** 1 مشاريع المركزية، 2 مشاريع الأفرع الجغرافية */
  track?: number;
  id: number; name: string; defaultOrder: number; defaultWeight: number;
  linkedDocument: StudyLinkedDocument; linkedDocumentName: string; isActive: boolean;
}
export interface StudyStageTypeInput {
  name: string; defaultOrder: number; defaultWeight: number; linkedDocument: StudyLinkedDocument; isActive: boolean; track: number;
}
