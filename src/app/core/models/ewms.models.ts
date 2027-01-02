export interface Branch {
  id: number;
  name: string;
  description: string;
}

export interface Department {
  id: number;
  name: string;
  description: string;
  branchId: number;
  branchName: string;
  /** نوع القسم (DepartmentKind)، و null = «عام» */
  kind?: DepartmentKind | null;
  /** اسم النوع العربي جاهزاً للعرض من الخادم */
  kindName?: string;
}

/**
 * نوع القسم (تطابق DepartmentKind في الخادم، 2026-12-15). غيابه (null) = «عام».
 * القسم المختص في أمر بدء الدراسة المركزية من النوع CentralAdministrative وحده.
 */
export const DepartmentKind = {
  Central: 1,
  CentralAdministrative: 2,
  CentralGeographic: 3,
  Geographic: 4,
  GeographicAdministrative: 5,
} as const;
export type DepartmentKind = (typeof DepartmentKind)[keyof typeof DepartmentKind];

/** خيارات نوع القسم بترتيب الخادم، و«عام» قبلها (القيمة null) */
export const DEPARTMENT_KINDS: readonly { id: DepartmentKind; name: string }[] = [
  { id: DepartmentKind.Central, name: 'مركزي' },
  { id: DepartmentKind.CentralAdministrative, name: 'مركزي إداري' },
  { id: DepartmentKind.CentralGeographic, name: 'مركزي جغرافي' },
  { id: DepartmentKind.Geographic, name: 'جغرافي' },
  { id: DepartmentKind.GeographicAdministrative, name: 'جغرافي إداري' },
];
export const GENERAL_DEPARTMENT_KIND = 'عام';

export interface Permission {
  id: number;
  name: string;
  description: string;
}

export interface Office {
  id: number;
  name: string;
  description: string;
  departmentId: number;
  departmentName: string;
  branchId: number;
  branchName: string;
}

export interface Role {
  id: number;
  name: string;
  permissions: Permission[];
}

export interface User {
  officeId: number | null;
  officeName: string;
  id: number;
  fullName: string;
  email: string;
  /** الرقم الذاتي (فريد، اختياري) */
  personalIdNumber: string | null;
  /** رقم التواصل (هاتف سوري، اختياري) */
  phoneNumber: string | null;
  roleId: number;
  roleName: string;
  branchId: number | null;
  branchName: string;
  departmentId: number | null;
  departmentName: string;
  isActive: boolean;
  /** الدخول موقوف مؤقتاً حتى (UTC) بعد محاولات خاطئة متكررة — null إن لم يكن مقفلاً الآن */
  lockedUntil?: string | null;
  createdAt: string;
  /** له توقيع محفوظ؛ يعيده Auth/Me وحده */
  hasSignature?: boolean | null;
}
