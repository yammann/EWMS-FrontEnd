import { Injectable, computed, inject } from '@angular/core';
import {
  AppPermission,
  AppPermissionName,
  SUPERVISION_ACCEPTANCE_PROGRESS,
  SUPERVISION_DOCUMENTS_VIEW,
  SUPERVISION_READY_STUDIES,
  SUPERVISION_SIGN,
  SUPERVISION_VISITS_VIEW,
} from '@core/constants/access';
import { AuthService } from '@core/services/auth.service';

/**
 * ما يفتحه دور المستخدم في فرع الإشراف (الصفحات والتبويبات وأزرار الإضافة العامة).
 * حدّ كل صلاحية «مشاريع فرعي» يطبّقه الخادم، وأزرار كل سجل من أعلام can… وallowedStatuses التي يعيدها معه.
 */
@Injectable({ providedIn: 'root' })
export class SupervisionAccess {
  private auth = inject(AuthService);

  readonly can = computed(() => {
    const has = (p: AppPermissionName) => this.auth.hasPermission(p);
    this.auth.currentUser(); // يعاد الحساب عند تبديل المستخدم
    return {
      /** نظرة المؤسسة: يختار الفرع في الفلاتر وعند الإضافة */
      orgWide: has(AppPermission.ViewOrganizationDashboard),

      /** اللوحة والمعاملات المنتظرة */
      viewDashboard: has(AppPermission.ViewSupervisionContractingDashboard),
      exportStalled: has(AppPermission.ExportSupervisionStalledReport),
      viewIndicators: has(AppPermission.ViewSupervisionIndicators),
      exportIndicators: has(AppPermission.ExportSupervisionIndicatorsReport),

      viewReadyStudies: this.auth.hasAnyPermission(SUPERVISION_READY_STUDIES),
      viewProjects: has(AppPermission.ViewSupervisionProjects),
      createProject: has(AppPermission.CreateSupervisionProject),
      viewBoqs: has(AppPermission.ViewSupervisionBoqs),
      viewPrices: has(AppPermission.ViewSupervisionEstimatedPrices),
      exportBoq: has(AppPermission.ExportSupervisionBoq),

      viewTenders: has(AppPermission.ViewSupervisionTenders),
      createTender: has(AppPermission.CreateSupervisionTender),
      editTender: has(AppPermission.EditSupervisionTender),
      approveTender: has(AppPermission.ApproveSupervisionTender),

      viewContracts: has(AppPermission.ViewSupervisionContracts),
      createContract: has(AppPermission.CreateSupervisionContract),
      viewGuarantees: has(AppPermission.ViewSupervisionGuarantees),

      viewDocuments: this.auth.hasAnyPermission(SUPERVISION_DOCUMENTS_VIEW),
      viewGeneralDocuments: has(AppPermission.ViewSupervisionDocuments),
      createDocument: has(AppPermission.CreateSupervisionDocument),
      viewVisits: this.auth.hasAnyPermission(SUPERVISION_VISITS_VIEW),
      /** يرى زيارات الفرع كلها (وإلا زياراته وحدها)؛ والملاحظات له وحده */
      viewAllVisits: has(AppPermission.ViewSupervisionVisits),
      createVisit: has(AppPermission.CreateSupervisionVisit),
      viewQuantities: has(AppPermission.ViewSupervisionQuantities),
      createQuantities: has(AppPermission.CreateSupervisionQuantityReport),
      viewMaterials: has(AppPermission.ViewSupervisionMaterials),
      createMaterials: has(AppPermission.CreateSupervisionMaterialReport),

      /** يوقّع وثائق الاستلام بمنصب أو بعضوية لجنة */
      sign: this.auth.hasAnyPermission(SUPERVISION_SIGN),
      /** خطوات استلام العقد */
      viewAcceptanceProgress: this.auth.hasAnyPermission(SUPERVISION_ACCEPTANCE_PROGRESS),
      viewQuality: has(AppPermission.ViewSupervisionQualityReports),
      createQuality: has(AppPermission.CreateSupervisionQualityReport),
      viewPriceMatches: has(AppPermission.ViewSupervisionPriceMatches),
      createPriceMatch: has(AppPermission.CreateSupervisionPriceMatch),
      /** المحضران والتسليم للاستثمار */
      viewAcceptances: has(AppPermission.ViewSupervisionAcceptances),
      createAcceptance: has(AppPermission.CreateSupervisionAcceptance),
      viewChanges: has(AppPermission.ViewSupervisionContractChanges),
      viewWarnings: has(AppPermission.ViewSupervisionWarnings),
      createWarning: has(AppPermission.CreateSupervisionWarning),
      viewPenalties: has(AppPermission.ViewSupervisionPenalties),
      createPenalty: has(AppPermission.CreateSupervisionPenalty),
      viewEvaluations: has(AppPermission.ViewSupervisionEvaluations),
      createEvaluation: has(AppPermission.CreateSupervisionEvaluation),

      viewContractors: has(AppPermission.ViewSupervisionContractors),
      createContractor: has(AppPermission.CreateSupervisionContractor),

      viewSettings: has(AppPermission.ViewSupervisionSettings),
      viewExecutingBranches: has(AppPermission.ViewSupervisionExecutingBranches),
      createExecutingBranch: has(AppPermission.CreateSupervisionExecutingBranch),
      viewLog: has(AppPermission.ViewSupervisionActivityLog),
    };
  });
}
