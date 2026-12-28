import { Injectable, computed, inject } from '@angular/core';
import {
  AppPermission,
  AppPermissionName,
  SUPERVISION_DOCUMENTS_VIEW,
  SUPERVISION_READY_STUDIES,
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

      viewReadyStudies: this.auth.hasAnyPermission(SUPERVISION_READY_STUDIES),
      viewProjects: has(AppPermission.ViewSupervisionProjects),
      createProject: has(AppPermission.CreateSupervisionProject),
      viewBoqs: has(AppPermission.ViewSupervisionBoqs),
      viewPrices: has(AppPermission.ViewSupervisionEstimatedPrices),
      exportBoq: has(AppPermission.ExportSupervisionBoq),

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

      viewContractors: has(AppPermission.ViewSupervisionContractors),
      createContractor: has(AppPermission.CreateSupervisionContractor),

      viewSettings: has(AppPermission.ViewSupervisionSettings),
      viewExecutingBranches: has(AppPermission.ViewSupervisionExecutingBranches),
      createExecutingBranch: has(AppPermission.CreateSupervisionExecutingBranch),
      viewLog: has(AppPermission.ViewSupervisionActivityLog),
    };
  });
}
