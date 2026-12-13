import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from '@core/services/api.service';
import { query } from '@core/http/query';
import {
  CoordinationHead,
  StudyBranch,
  StudyBranchInput,
  StudyEmployee,
  StudyLookup,
  StudyLookupInput,
  StudySubBeneficiary,
  StudySubBeneficiaryInput,
} from './studies.models';

/** قوائم الدراسات البسيطة (اسم + فعّال) */
export type StudySimpleLookupKind = 'attachmentTypes' | 'disciplines' | 'beneficiaries';
const SIMPLE_ROUTES: Record<StudySimpleLookupKind, string> = {
  attachmentTypes: '/StudyLookups/AttachmentTypes',
  disciplines: '/StudyLookups/Disciplines',
  beneficiaries: '/StudyLookups/Beneficiaries',
};

/**
 * قوائم فرع الدراسات: أنواع المرفقات، الاختصاصات الهندسية، الجهات المستفيدة، وأفرع الدراسات.
 * (أنواع المراحل حُذفت 2026-12-01: مراحل العمل تُضاف إلى المشروع باسم يكتبه القسم.)
 * القراءة: الاختصاصات بـ ViewStudyLookups، وأنواع المرفقات لمن يرى أي مستند (AnyStudyView).
 * الجهات المستفيدة متاحة أيضاً لمن ينشئ أو يعدّل طلب دراسة.
 * المعطّل يبقى في السجلات القديمة ولا يظهر في النماذج الجديدة (activeOnly).
 */
@Injectable({ providedIn: 'root' })
export class StudyLookupsService {
  private api = inject(ApiService);

  /**
   * موظفو فرع الدراسة النشطون لقوائم الاختيار (مدير المشروع، المهندسون، أعضاء القسم المشارك مع departmentId).
   * الحد فرع المستخدم؛ من يتصفح المؤسسة يمرّر branchId (فرع الدراسة) أو departmentId — ما فيها هو ما يقبله الخادم.
   */
  employees(
    filter: { branchId?: number | null; departmentId?: number | null } = {},
  ): Observable<StudyEmployee[]> {
    return this.api.get<StudyEmployee[]>('/StudyLookups/Employees' + query(filter));
  }

  /** أفرع الدراسات في فرع المستخدم (كل الفروع لنظرة المؤسسة) */
  studyBranches(activeOnly = false): Observable<StudyBranch[]> {
    return this.api.get<StudyBranch[]>(
      '/StudyLookups/StudyBranches/GetAll' + query({ activeOnly: activeOnly || null }),
    );
  }

  createStudyBranch(body: StudyBranchInput) {
    return this.api.post<StudyBranch>('/StudyLookups/StudyBranches/Create', body);
  }
  updateStudyBranch(id: number, body: StudyBranchInput) {
    return this.api.put<StudyBranch>(`/StudyLookups/StudyBranches/Update/${id}`, body);
  }
  deleteStudyBranch(id: number) {
    return this.api.delete<{ message: string }>(`/StudyLookups/StudyBranches/Delete/${id}`);
  }

  /** رؤساء قسم التنسيق والارتباط (branchId لمن يتصفح المؤسسة) */
  coordinationHeads(branchId?: number | null) {
    return this.api.get<CoordinationHead[]>(
      '/StudyLookups/CoordinationHeads' + query({ branchId }),
    );
  }

  /**
   * الجهات الفرعية مرتبة بالجهة الرئيسية ثم الاسم. activeOnly = الفعّالة وجهتها الرئيسية فعّالة (لنموذج الطلب).
   * القراءة كقراءة الجهات المستفيدة، والإدارة بصلاحيات قوائم الدراسات.
   */
  subBeneficiaries(
    filter: { mainBeneficiaryId?: number | null; activeOnly?: boolean } = {},
  ): Observable<StudySubBeneficiary[]> {
    return this.api.get<StudySubBeneficiary[]>(
      '/StudyLookups/SubBeneficiaries/GetAll' +
        query({
          mainBeneficiaryId: filter.mainBeneficiaryId,
          activeOnly: filter.activeOnly || null,
        }),
    );
  }
  createSubBeneficiary(body: StudySubBeneficiaryInput) {
    return this.api.post<StudySubBeneficiary>('/StudyLookups/SubBeneficiaries/Create', body);
  }
  updateSubBeneficiary(id: number, body: StudySubBeneficiaryInput) {
    return this.api.put<StudySubBeneficiary>(`/StudyLookups/SubBeneficiaries/Update/${id}`, body);
  }
  deleteSubBeneficiary(id: number) {
    return this.api.delete<{ message: string }>(`/StudyLookups/SubBeneficiaries/Delete/${id}`);
  }

  lookup(kind: StudySimpleLookupKind, activeOnly = false): Observable<StudyLookup[]> {
    return this.api.get<StudyLookup[]>(
      `${SIMPLE_ROUTES[kind]}/GetAll` + query({ activeOnly: activeOnly || null }),
    );
  }
  createLookup(kind: StudySimpleLookupKind, body: StudyLookupInput) {
    return this.api.post<StudyLookup>(`${SIMPLE_ROUTES[kind]}/Create`, body);
  }
  updateLookup(kind: StudySimpleLookupKind, id: number, body: StudyLookupInput) {
    return this.api.put<StudyLookup>(`${SIMPLE_ROUTES[kind]}/Update/${id}`, body);
  }
  deleteLookup(kind: StudySimpleLookupKind, id: number) {
    return this.api.delete<{ message: string }>(`${SIMPLE_ROUTES[kind]}/Delete/${id}`);
  }
}
