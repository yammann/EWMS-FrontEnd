/** تعريف قسم ثابت: مجموعات بأسماء صلاحياتها */
export interface PermissionSectionDef {
  key: string;
  title: string;
  groups: { key: string; title: string; names: string[] }[];
}

/**
 * أقسام شجرة الصلاحيات في نافذتي الدور: أقسام ثابتة (عناوين في أعلى القائمة) ← مجموعات قابلة للطي ← صلاحيات.
 * ما لا يرد هنا من صلاحيات جديدة يظهر في قسم «أخرى» فلا يضيع — أضفه لمجموعته حين تُضاف إلى AppPermissions في الباكاند
 * (يفحص ذلك اختبار العقد permission-sections.spec.ts).
 */
export const PERMISSION_SECTIONS: PermissionSectionDef[] = [
  {
    key: 'vacations',
    title: 'الإجازات',
    groups: [
      {
        key: 'vac-own',
        title: 'طلبات الإجازة',
        names: ['ViewVacations', 'CreateVacation', 'CancelVacation', 'PrintVacation'],
      },
      {
        key: 'vac-view',
        title: 'الاطلاع على إجازات الآخرين',
        names: ['ViewDepartmentVacations', 'ViewBranchVacations'],
      },
      {
        key: 'vac-approve',
        title: 'الموافقة على الإجازات',
        names: ['ApproveVacationFirst', 'ApproveVacationFinal'],
      },
      {
        key: 'vacation-types',
        title: 'أنواع الإجازات',
        names: [
          'ViewVacationTypes',
          'CreateVacationType',
          'EditVacationType',
          'DeleteVacationType',
        ],
      },
      {
        key: 'holidays',
        title: 'العطل الرسمية',
        names: ['ViewHolidays', 'CreateHoliday', 'EditHoliday', 'DeleteHoliday'],
      },
    ],
  },
  {
    key: 'tasks',
    title: 'المهام',
    groups: [
      {
        key: 'task-board',
        title: 'لوحة المهام',
        names: [
          'ViewTaskBoard',
          'AssignTaskToDepartment',
          'AssignTaskToOffice',
          'AssignTaskToUser',
          'HandleUnitTasks',
          'ViewTaskStats',
        ],
      },
      {
        key: 'todo-lists',
        title:
          'مفكرتي — قوائم المهام الشخصية (قوائمه هو فقط؛ البنود والتثبيت والأرشفة بصلاحية التعديل)',
        names: ['ViewToDoLists', 'CreateToDoList', 'EditToDoList', 'DeleteToDoList'],
      },
    ],
  },
  {
    key: 'maintenance',
    title: 'الصيانة',
    groups: [
      {
        key: 'maint-requests',
        title: 'طلبات الصيانة',
        names: [
          'ViewMaintenanceRequests',
          'CreateMaintenanceRequest',
          'EditMaintenanceRequest',
          'ChangeMaintenanceStatus',
          'DeleteMaintenanceRequest',
          'AssignMaintenanceRequest',
          'RequestMaintenanceTransfer',
        ],
      },
      {
        key: 'maint-mine',
        title: 'متابعة أجهزتي في الصيانة',
        names: ['ViewMyMaintenanceRequests'],
      },
      {
        key: 'maint-devices',
        title: 'أجهزة الصيانة',
        names: [
          'ViewMaintenanceDevices',
          'CreateMaintenanceDevice',
          'EditMaintenanceDevice',
          'DeleteMaintenanceDevice',
        ],
      },
      {
        key: 'maint-parts',
        title: 'قطع الغيار (مخزون القسم والصرف على الطلبات)',
        names: [
          'ViewSpareParts',
          'CreateSparePart',
          'EditSparePart',
          'DeleteSparePart',
          'ReceiveSpareParts',
          'AdjustSparePartStock',
          'IssueSparePart',
          'ViewSparePartReports',
        ],
      },
      {
        key: 'maint-tasks',
        title: 'مهام الصيانة',
        names: [
          'ViewMaintenanceTasks',
          'CreateMaintenanceTask',
          'EditMaintenanceTask',
          'DeleteMaintenanceTask',
          'AssignMaintenanceTask',
        ],
      },
      {
        key: 'maint-department',
        title: 'الإشراف على صيانة القسم',
        names: ['ViewDepartmentMaintenance', 'ViewMaintenanceStats', 'SignMaintenanceReceipt'],
      },
      {
        key: 'maint-lookups',
        title: 'جداول الصيانة (أنواع الأجهزة والشركات والأعطال والحالات)',
        names: [
          'ViewMaintenanceLookups',
          'CreateMaintenanceLookup',
          'EditMaintenanceLookup',
          'DeleteMaintenanceLookup',
        ],
      },
    ],
  },
  {
    key: 'studies',
    title: 'فرع الدراسات المركزية',
    groups: [
      {
        key: 'study-lookups',
        title: 'القوائم (أفرع الدراسات والمرفقات والاختصاصات والجهات المستفيدة)',
        names: ['ViewStudyLookups', 'CreateStudyLookup', 'EditStudyLookup', 'DeleteStudyLookup'],
      },
      {
        key: 'study-requests',
        title: 'طلبات تجهيز الدراسة',
        names: [
          'ViewStudyRequests',
          'CreateStudyRequest',
          'EditStudyRequest',
          'DeleteStudyRequest',
        ],
      },
      {
        key: 'study-assignments',
        title: 'التكليفات الداخلية IPA',
        names: [
          'ViewStudyAssignments',
          'CreateStudyAssignment',
          'EditStudyAssignment',
          'DeleteStudyAssignment',
        ],
      },
      {
        key: 'study-responses',
        title: 'إشعارات الرد',
        names: [
          'ViewStudyResponses',
          'CreateStudyResponse',
          'EditStudyResponse',
          'EditStudyResponsePlanning',
          'SetStudyPlanningOfficeDuration',
          'DeleteStudyResponse',
        ],
      },
      {
        key: 'study-diwan',
        title: 'معاملات الديوان',
        names: [
          'ViewStudyDiwanTransactions',
          'CreateStudyDiwanTransaction',
          'EditStudyDiwanTransaction',
          'DeleteStudyDiwanTransaction',
          'HandleStudyDiwanRejection',
        ],
      },
      {
        key: 'study-start-orders',
        title: 'أوامر بدء الدراسة PIO',
        names: [
          'ViewStudyStartOrders',
          'CreateStudyStartOrder',
          'EditStudyStartOrder',
          'DeleteStudyStartOrder',
        ],
      },
      {
        key: 'study-signatures',
        title: 'التواقيع (صلاحية لكل صفة موقّع)',
        names: [
          'SignStudyAsFollowingDepartment',
          'SignStudyAsPlanning',
          'SignStudyAsBranchHead',
          'SignStudyAsSendingDepartment',
          'SignStudyAsDesignManagement',
          'SignStudyAsQualityControl',
          'SignStudyAsProjectManagement',
          'SignStudyAsCoordination',
        ],
      },
      {
        key: 'study-projects',
        title: 'المشاريع والفريق',
        names: [
          'ViewStudyProjects',
          'FollowStudyProjects',
          'ViewFullStudyProject',
          'ViewDepartmentStudyTasks',
          'ViewOfficeStudyTasks',
          'CreateStudyProject',
          'EditStudyProject',
          'DeleteStudyProject',
          'ReopenStudyProject',
          'UploadStudyExecutionSchedule',
          'AddStudyProjectDepartment',
          'RemoveStudyProjectDepartment',
          'AddStudyProjectMember',
          'RemoveStudyProjectMember',
        ],
      },
      {
        key: 'study-archive',
        title: 'الطباعة والأرشفة وتأكيد التسليم',
        names: ['ArchiveStudyProjectDrawings', 'ConfirmStudyProjectHandover'],
      },
      {
        key: 'study-stages',
        title: 'المراحل والمهام',
        names: [
          'CreateStudyStage',
          'EditStudyStage',
          'DeleteStudyStage',
          'CloseStudyStage',
          'CreateStudyTask',
          'EditStudyTask',
          'DeleteStudyTask',
          'UpdateStudyTaskProgress',
        ],
      },
      {
        key: 'study-drawings',
        title: 'المخططات واعتماد المخططات الأولي CDA',
        names: [
          'ViewStudyDrawings',
          'CreateStudyDrawing',
          'EditStudyDrawing',
          'DeleteStudyDrawing',
          'ReviewStudyDrawing',
          'CreateArchitecturalVersion',
          'EditArchitecturalVersion',
          'DeleteArchitecturalVersion',
          'CreateDesignApproval',
          'EditDesignApproval',
          'DeleteDesignApproval',
        ],
      },
      {
        key: 'study-log',
        title: 'الإلغاء وسجل الدراسة',
        names: [
          'CancelStudyDocuments',
          'ViewStudyActivityLog',
          'PrintStudyDocuments',
          'ViewStudyDashboard',
        ],
      },
    ],
  },
  {
    key: 'supervision',
    title: 'الإشراف الهندسي',
    groups: [
      {
        key: 'supervision-studies',
        title: 'الدراسات المسلَّمة وملفها',
        names: ['ViewStudiesReadyForExecution', 'ViewSupervisionStudyFiles'],
      },
      {
        key: 'supervision-monitoring',
        title: 'متابعة التعاقد',
        names: ['ViewSupervisionContractingDashboard', 'ViewSupervisionIndicators'],
      },
      {
        key: 'supervision-projects',
        title: 'مشاريع الإشراف',
        names: [
          'ViewSupervisionProjects',
          'CreateSupervisionProject',
          'EditSupervisionProject',
          'DeleteSupervisionProject',
          'ChangeSupervisionProjectStatus',
        ],
      },
      {
        key: 'supervision-boqs',
        title: 'جداول الكميات',
        names: [
          'ViewSupervisionBoqs',
          'ViewSupervisionEstimatedPrices',
          'ImportSupervisionBoq',
          'DeleteSupervisionBoq',
          'ExportSupervisionBoq',
        ],
      },
      {
        key: 'supervision-contracts',
        title: 'العقود',
        names: [
          'ViewSupervisionContracts',
          'CreateSupervisionContract',
          'EditSupervisionContract',
          'DeleteSupervisionContract',
          'SignSupervisionContract',
          'CloseSupervisionContract',
        ],
      },
      {
        key: 'supervision-changes',
        title: 'أوامر التغيير وملاحق العقود',
        names: [
          'ViewSupervisionContractChanges',
          'CreateSupervisionContractChange',
          'EditSupervisionContractChange',
          'DeleteSupervisionContractChange',
        ],
      },
      {
        key: 'supervision-warnings',
        title: 'إنذارات المقاولين',
        names: [
          'ViewSupervisionWarnings',
          'CreateSupervisionWarning',
          'EditSupervisionWarning',
          'DeleteSupervisionWarning',
        ],
      },
      {
        key: 'supervision-guarantees',
        title: 'تأمينات العقود وكفالاتها',
        names: [
          'ViewSupervisionGuarantees',
          'CreateSupervisionGuarantee',
          'EditSupervisionGuarantee',
          'DeleteSupervisionGuarantee',
          'DecideSupervisionGuarantee',
        ],
      },
      {
        key: 'supervision-tenders',
        title: 'عمليات التعاقد',
        names: [
          'ViewSupervisionTenders',
          'CreateSupervisionTender',
          'EditSupervisionTender',
          'DeleteSupervisionTender',
          'ApproveSupervisionTender',
          'AnnounceSupervisionTender',
          'CloseSupervisionTender',
        ],
      },
      {
        key: 'supervision-tender-secret',
        title: 'السعر السري لعمليات التعاقد',
        names: ['ViewSupervisionTenderSecretValue', 'SetSupervisionTenderSecretValue'],
      },
      {
        key: 'supervision-bids',
        title: 'عروض المقاولين',
        names: ['ReceiveSupervisionBid', 'EvaluateSupervisionBid', 'EnterSupervisionBidPrices'],
      },
      {
        key: 'supervision-tender-sessions',
        title: 'محاضر جلسات الفض',
        names: [
          'CreateSupervisionTenderSession',
          'EditSupervisionTenderSession',
          'DeleteSupervisionTenderSession',
        ],
      },
      {
        key: 'supervision-tender-awards',
        title: 'كتب اعتماد الترسية',
        names: [
          'CreateSupervisionTenderAward',
          'EditSupervisionTenderAward',
          'DeleteSupervisionTenderAward',
        ],
      },
      {
        key: 'supervision-complaints',
        title: 'تظلمات العارضين',
        names: ['RecordSupervisionComplaint', 'DecideSupervisionComplaint'],
      },
      {
        key: 'supervision-documents',
        title: 'وثائق الموقع وأرشفتها',
        names: [
          'ViewSupervisionDocuments',
          'CreateSupervisionDocument',
          'EditSupervisionDocument',
          'DeleteSupervisionDocument',
          'ArchiveSupervisionDocument',
        ],
      },
      {
        key: 'supervision-visits',
        title: 'الزيارات الميدانية وملاحظاتها',
        names: [
          'ViewSupervisionVisits',
          'CreateSupervisionVisit',
          'EditSupervisionVisit',
          'DeleteSupervisionVisit',
          'EnterSupervisionVisitResults',
        ],
      },
      {
        key: 'supervision-quantities',
        title: 'حصر الكميات المنفذة',
        names: [
          'ViewSupervisionQuantities',
          'CreateSupervisionQuantityReport',
          'EditSupervisionQuantityReport',
          'DeleteSupervisionQuantityReport',
        ],
      },
      {
        key: 'supervision-materials',
        title: 'مطابقة مواد المستودع',
        names: [
          'ViewSupervisionMaterials',
          'CreateSupervisionMaterialReport',
          'EditSupervisionMaterialReport',
          'DeleteSupervisionMaterialReport',
        ],
      },
      {
        key: 'supervision-quality',
        title: 'تقارير لجنة الجودة',
        names: [
          'ViewSupervisionQualityReports',
          'CreateSupervisionQualityReport',
          'EditSupervisionQualityReport',
          'DeleteSupervisionQualityReport',
        ],
      },
      {
        key: 'supervision-price-matches',
        title: 'مطابقة الكشوف المالية',
        names: [
          'ViewSupervisionPriceMatches',
          'CreateSupervisionPriceMatch',
          'EditSupervisionPriceMatch',
          'DeleteSupervisionPriceMatch',
        ],
      },
      {
        key: 'supervision-acceptances',
        title: 'الاستلام والتسليم للاستثمار',
        names: [
          'ViewSupervisionAcceptances',
          'CreateSupervisionAcceptance',
          'EditSupervisionAcceptance',
          'DeleteSupervisionAcceptance',
        ],
      },
      {
        key: 'supervision-penalties',
        title: 'غرامات التأخير',
        names: [
          'ViewSupervisionPenalties',
          'CreateSupervisionPenalty',
          'EditSupervisionPenalty',
          'DeleteSupervisionPenalty',
        ],
      },
      {
        key: 'supervision-evaluations',
        title: 'تقييم المقاولين',
        names: [
          'ViewSupervisionEvaluations',
          'CreateSupervisionEvaluation',
          'EditSupervisionEvaluation',
          'DeleteSupervisionEvaluation',
        ],
      },
      {
        key: 'supervision-sign',
        title: 'توقيع وثائق الاستلام (كل منصب بصلاحيته)',
        names: [
          'SignSupervisionAsBranchHead',
          'SignSupervisionAsProjectManagement',
          'SignSupervisionAsQualityControl',
          'SignSupervisionAsSurvey',
          'SignSupervisionAsPricing',
          'SignSupervisionAsWarehouses',
          'SignSupervisionAsFinance',
          'SignSupervisionAsContracts',
          'SignSupervisionAsMember',
        ],
      },
      {
        key: 'supervision-contractors',
        title: 'المقاولون (سجل مشترك بين الأفرع)',
        names: [
          'ViewSupervisionContractors',
          'CreateSupervisionContractor',
          'EditSupervisionContractor',
          'DeleteSupervisionContractor',
          'ChangeSupervisionContractorStatus',
        ],
      },
      {
        key: 'supervision-settings',
        title: 'الشروط والمهل والأفرع التنفيذية',
        names: [
          'ViewSupervisionSettings',
          'EditSupervisionSettings',
          'ViewSupervisionExecutingBranches',
          'CreateSupervisionExecutingBranch',
          'EditSupervisionExecutingBranch',
          'DeleteSupervisionExecutingBranch',
        ],
      },
      { key: 'supervision-log', title: 'سجل نشاط الإشراف', names: ['ViewSupervisionActivityLog'] },
    ],
  },
  {
    key: 'general',
    title: 'عام',
    groups: [
      { key: 'notifications', title: 'الإشعارات', names: ['ViewNotifications'] },
      { key: 'signature', title: 'التوقيع الإلكتروني', names: ['ManageMySignature'] },
    ],
  },
  {
    key: 'sites',
    title: 'الخريطة والمواقع',
    groups: [
      {
        key: 'sites',
        title: 'سجل المواقع المشترك بين الفروع',
        names: ['ViewSites', 'CreateSite', 'EditSite', 'DeleteSite'],
      },
      { key: 'branch-map', title: 'خريطة الفرع', names: ['ViewBranchMap'] },
      {
        key: 'map-layers',
        title: 'طبقات الفرع وحقولها (الطبقة ملك الفرع)',
        names: ['ViewMapLayers', 'CreateMapLayer', 'EditMapLayer', 'DeleteMapLayer'],
      },
      {
        key: 'map-entries',
        title: 'سجلات الطبقات على المواقع (السجل ملك قسم من أضافه)',
        names: [
          'ViewDepartmentMapEntries',
          'ViewBranchMapEntries',
          'CreateMapEntry',
          'EditMapEntry',
          'DeleteMapEntry',
        ],
      },
    ],
  },
  {
    key: 'devices',
    title: 'توثيق الأجهزة',
    groups: [
      {
        key: 'devices',
        title: 'كتالوج الأجهزة والتركيبات (التركيب ملك قسم من أضافه)',
        names: [
          'ViewDevices',
          'ViewBranchDevices',
          'CreateDevice',
          'EditDevice',
          'DeleteDevice',
          'RevealDevicePasswords',
        ],
      },
    ],
  },
  {
    key: 'dashboards',
    title: 'لوحات المتابعة',
    groups: [
      {
        key: 'dashboards',
        title: 'لوحات المتابعة',
        names: [
          'ViewOrganizationDashboard',
          'ViewBranchDashboard',
          'ViewDepartmentDashboard',
          'ViewOfficeDashboard',
          'ViewMyDashboard',
        ],
      },
    ],
  },
  {
    key: 'reports',
    title: 'التقارير',
    groups: [
      {
        key: 'reports-vac',
        title: 'تقارير الإجازات',
        names: ['ExportVacationsReport', 'ExportVacationUsageReport'],
      },
      {
        key: 'reports-staff',
        title: 'تقارير الموظفين والهيكل',
        names: ['ExportUsersReport', 'ExportStructureReport'],
      },
      {
        key: 'reports-maint',
        title: 'تقارير الصيانة وقطع الغيار',
        names: [
          'ExportMaintenanceRequestsReport',
          'ExportTechniciansReport',
          'ExportSparePartMovementsReport',
          'ExportSparePartStockReport',
        ],
      },
      {
        key: 'reports-devices',
        title: 'تقارير الأجهزة والخريطة',
        names: ['ExportInstallationsReport', 'ExportSitesReport', 'ExportMapEntriesReport'],
      },
      {
        key: 'reports-studies',
        title: 'تقارير فرع الدراسات',
        names: [
          'ExportStudyRequestsReport',
          'ExportStalledStudiesReport',
          'ExportStudyAssignmentDeadlinesReport',
          'ExportStudyDiwanReport',
          'ExportStudySignaturesReport',
          'ExportStudyCostsReport',
          'ExportStudyBuildingsReport',
          'ExportStudyResourcesReport',
          'ExportStudyRecommendationsReport',
          'ExportStudyProjectsReport',
          'ExportStudyLateStagesReport',
          'ExportStudyTaskLoadReport',
          'ExportStudyQualityReport',
          'ExportStudyDrawingsReport',
          'ExportStudyDeliveredReport',
        ],
      },
      {
        key: 'reports-supervision',
        title: 'تقارير الإشراف الهندسي',
        names: [
          'ExportSupervisionIndicatorsReport',
          'ExportSupervisionStalledReport',
          'ExportSupervisionTendersReport',
          'ExportSupervisionBidsReport',
          'ExportSupervisionContractsReport',
          'ExportSupervisionGuaranteesReport',
          'ExportSupervisionContractorsReport',
          'ExportSupervisionPenaltiesReport',
          'ExportSupervisionDocumentsReport',
          'ExportSupervisionProjectsReport',
          'ExportSupervisionVisitsReport',
          'ExportSupervisionFindingsReport',
          'ExportSupervisionChangesReport',
          'ExportSupervisionWarningsReport',
        ],
      },
      {
        key: 'reports-other',
        title: 'تصدير لوحة المهام وسجل السحب',
        names: ['ExportTasksReport', 'ViewReportLog'],
      },
    ],
  },
  {
    key: 'admin',
    title: 'الإدارة والهيكل',
    groups: [
      {
        key: 'users',
        title: 'الموظفون',
        names: ['ViewUsers', 'CreateUser', 'EditUser', 'ToggleUserActive', 'DeleteUser'],
      },
      {
        key: 'roles',
        title: 'الأدوار والصلاحيات',
        names: ['ViewRoles', 'CreateRole', 'EditRole', 'DeleteRole'],
      },
      {
        key: 'branches',
        title: 'الفروع',
        names: ['ViewBranches', 'CreateBranch', 'EditBranch', 'DeleteBranch'],
      },
      {
        key: 'departments',
        title: 'الأقسام',
        names: ['ViewDepartments', 'CreateDepartment', 'EditDepartment', 'DeleteDepartment'],
      },
      {
        key: 'offices',
        title: 'المكاتب',
        names: ['ViewOffices', 'CreateOffice', 'EditOffice', 'DeleteOffice'],
      },
      {
        key: 'welcome-messages',
        title: 'رسائل الدوام والترحيب (للمؤسسة كلها)',
        names: [
          'ViewWelcomeMessages',
          'CreateWelcomeMessage',
          'EditWelcomeMessage',
          'DeleteWelcomeMessage',
        ],
      },
      {
        key: 'workday-settings',
        title: 'إعدادات الدوام ومواقيت الصلاة (للمؤسسة كلها)',
        names: ['ViewWorkdaySettings', 'EditWorkdaySettings'],
      },
    ],
  },
];
