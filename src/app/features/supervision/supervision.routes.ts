import { Routes } from '@angular/router';
import {
  AppPermission,
  SUPERVISION_ACCEPTANCES_PAGE,
  SUPERVISION_ACCEPTANCE_PROGRESS,
  SUPERVISION_CONTRACTS_PAGE,
  SUPERVISION_DOCUMENTS_VIEW,
  SUPERVISION_DOCUMENT_READ,
  SUPERVISION_MONITORING_PAGE,
  SUPERVISION_PROJECTS_PAGE,
  SUPERVISION_SETTINGS_PAGE,
  SUPERVISION_SIGN,
  SUPERVISION_VISITS_VIEW,
} from '@core/constants/access';
import { permissionGuard } from '@core/guards/permission.guard';

/** المطبوعات خارج الإطار العام (بلا سايدبار): ورقة الزيارة P_03، وورقة كل وثيقة إلكترونية */
export const SUPERVISION_PRINT_ROUTES: Routes = [
  {
    path: 'supervision/visits/print/:id',
    canActivate: [permissionGuard],
    data: { anyPermission: SUPERVISION_VISITS_VIEW, back: '/supervision/visits', noPreload: true },
    loadComponent: () =>
      import('./pages/visit-print-page/visit-print-page').then((m) => m.VisitPrintPage),
  },
  {
    path: 'supervision/tenders/announcement/:id',
    canActivate: [permissionGuard],
    data: {
      permission: AppPermission.ViewSupervisionTenders,
      back: '/supervision/tenders',
      noPreload: true,
    },
    loadComponent: () =>
      import('./pages/announcement-print-page/announcement-print-page').then(
        (m) => m.AnnouncementPrintPage,
      ),
  },
  {
    path: 'supervision/print/:id',
    canActivate: [permissionGuard],
    data: {
      anyPermission: SUPERVISION_DOCUMENT_READ,
      back: '/supervision/documents',
      noPreload: true,
    },
    loadComponent: () =>
      import('./pages/document-print-page/document-print-page').then((m) => m.DocumentPrintPage),
  },
];

/**
 * فرع الإشراف الهندسي: المشاريع والتعاقد عليها وعقودها وكفالاتها، ووثائقها وزياراتها، وسجل المقاولين، والإعدادات.
 * حدّ كل صلاحية «مشاريع فرعي» يطبّقه الخادم.
 */
export const SUPERVISION_ROUTES: Routes = [
  {
    path: 'supervision',
    children: [
      {
        path: 'monitoring',
        canActivate: [permissionGuard],
        data: { anyPermission: SUPERVISION_MONITORING_PAGE },
        loadComponent: () =>
          import('./pages/monitoring-page/monitoring-page').then((m) => m.MonitoringPage),
      },
      {
        path: 'projects',
        canActivate: [permissionGuard],
        data: { anyPermission: SUPERVISION_PROJECTS_PAGE },
        loadComponent: () =>
          import('./pages/projects-page/projects-page').then((m) => m.SupervisionProjectsPage),
      },
      {
        path: 'projects/:id',
        canActivate: [permissionGuard],
        data: { permission: AppPermission.ViewSupervisionProjects, back: '/supervision/projects' },
        loadComponent: () =>
          import('./pages/project-page/project-page').then((m) => m.SupervisionProjectPage),
      },
      {
        path: 'projects/:id/boq',
        canActivate: [permissionGuard],
        data: { permission: AppPermission.ImportSupervisionBoq, back: '/supervision/projects' },
        loadComponent: () =>
          import('./pages/boq-entry-page/boq-entry-page').then((m) => m.BoqEntryPage),
      },
      {
        path: 'tenders',
        canActivate: [permissionGuard],
        data: { permission: AppPermission.ViewSupervisionTenders },
        loadComponent: () => import('./pages/tenders-page/tenders-page').then((m) => m.TendersPage),
      },
      {
        path: 'tenders/new',
        canActivate: [permissionGuard],
        data: { permission: AppPermission.CreateSupervisionTender, back: '/supervision/tenders' },
        loadComponent: () =>
          import('./pages/tender-form-page/tender-form-page').then((m) => m.TenderFormPage),
      },
      {
        path: 'tenders/:id',
        canActivate: [permissionGuard],
        data: { permission: AppPermission.ViewSupervisionTenders, back: '/supervision/tenders' },
        loadComponent: () => import('./pages/tender-page/tender-page').then((m) => m.TenderPage),
      },
      {
        path: 'tenders/:id/edit',
        canActivate: [permissionGuard],
        data: { permission: AppPermission.EditSupervisionTender, back: '/supervision/tenders' },
        loadComponent: () =>
          import('./pages/tender-form-page/tender-form-page').then((m) => m.TenderFormPage),
      },
      {
        path: 'bids/:id',
        canActivate: [permissionGuard],
        data: { permission: AppPermission.ViewSupervisionTenders, back: '/supervision/tenders' },
        loadComponent: () => import('./pages/bid-page/bid-page').then((m) => m.BidPage),
      },
      {
        path: 'bids/:id/evaluate',
        canActivate: [permissionGuard],
        data: { permission: AppPermission.EvaluateSupervisionBid, back: '/supervision/tenders' },
        loadComponent: () =>
          import('./pages/bid-evaluation-page/bid-evaluation-page').then(
            (m) => m.BidEvaluationPage,
          ),
      },
      {
        path: 'bids/:id/prices',
        canActivate: [permissionGuard],
        data: { permission: AppPermission.EnterSupervisionBidPrices, back: '/supervision/tenders' },
        loadComponent: () =>
          import('./pages/bid-prices-page/bid-prices-page').then((m) => m.BidPricesPage),
      },
      {
        path: 'tender-awards/:id',
        canActivate: [permissionGuard],
        data: {
          anyPermission: [AppPermission.ViewSupervisionTenders, ...SUPERVISION_SIGN],
          back: '/supervision/tenders',
        },
        loadComponent: () =>
          import('./pages/tender-award-page/tender-award-page').then((m) => m.TenderAwardPage),
      },
      {
        path: 'tender-sessions/:id',
        canActivate: [permissionGuard],
        data: {
          anyPermission: [AppPermission.ViewSupervisionTenders, ...SUPERVISION_SIGN],
          back: '/supervision/tenders',
        },
        loadComponent: () =>
          import('./pages/tender-session-page/tender-session-page').then(
            (m) => m.TenderSessionPage,
          ),
      },
      {
        path: 'contracts',
        canActivate: [permissionGuard],
        data: { anyPermission: SUPERVISION_CONTRACTS_PAGE },
        loadComponent: () =>
          import('./pages/contracts-page/contracts-page').then((m) => m.ContractsPage),
      },
      {
        path: 'contracts/new',
        canActivate: [permissionGuard],
        data: {
          permission: AppPermission.CreateSupervisionContract,
          back: '/supervision/contracts',
        },
        loadComponent: () =>
          import('./pages/contract-form-page/contract-form-page').then((m) => m.ContractFormPage),
      },
      {
        path: 'contracts/:id',
        canActivate: [permissionGuard],
        data: {
          permission: AppPermission.ViewSupervisionContracts,
          back: '/supervision/contracts',
        },
        loadComponent: () =>
          import('./pages/contract-page/contract-page').then((m) => m.ContractPage),
      },
      {
        path: 'contracts/:id/edit',
        canActivate: [permissionGuard],
        data: { permission: AppPermission.EditSupervisionContract, back: '/supervision/contracts' },
        loadComponent: () =>
          import('./pages/contract-form-page/contract-form-page').then((m) => m.ContractFormPage),
      },
      {
        path: 'contracts/:id/acceptance',
        canActivate: [permissionGuard],
        data: { anyPermission: SUPERVISION_ACCEPTANCE_PROGRESS, back: '/supervision/contracts' },
        loadComponent: () =>
          import('./pages/contract-acceptance-page/contract-acceptance-page').then(
            (m) => m.ContractAcceptancePage,
          ),
      },
      {
        path: 'acceptances',
        canActivate: [permissionGuard],
        data: { anyPermission: SUPERVISION_ACCEPTANCES_PAGE },
        loadComponent: () =>
          import('./pages/acceptances-page/acceptances-page').then((m) => m.AcceptancesPage),
      },
      {
        path: 'acceptances/:id',
        canActivate: [permissionGuard],
        data: {
          anyPermission: [AppPermission.ViewSupervisionAcceptances, ...SUPERVISION_SIGN],
          back: '/supervision/acceptances',
        },
        loadComponent: () =>
          import('./pages/acceptance-record-page/acceptance-record-page').then(
            (m) => m.AcceptanceRecordPage,
          ),
      },
      {
        path: 'quality-reports/new',
        canActivate: [permissionGuard],
        data: {
          permission: AppPermission.CreateSupervisionQualityReport,
          back: '/supervision/acceptances',
        },
        loadComponent: () =>
          import('./pages/quality-report-form-page/quality-report-form-page').then(
            (m) => m.QualityReportFormPage,
          ),
      },
      {
        path: 'quality-reports/:id',
        canActivate: [permissionGuard],
        data: {
          anyPermission: [AppPermission.ViewSupervisionQualityReports, ...SUPERVISION_SIGN],
          back: '/supervision/acceptances',
        },
        loadComponent: () =>
          import('./pages/quality-report-page/quality-report-page').then(
            (m) => m.QualityReportPage,
          ),
      },
      {
        path: 'quality-reports/:id/edit',
        canActivate: [permissionGuard],
        data: {
          permission: AppPermission.EditSupervisionQualityReport,
          back: '/supervision/acceptances',
        },
        loadComponent: () =>
          import('./pages/quality-report-form-page/quality-report-form-page').then(
            (m) => m.QualityReportFormPage,
          ),
      },
      {
        path: 'investment-handovers/:id',
        canActivate: [permissionGuard],
        data: {
          anyPermission: [AppPermission.ViewSupervisionAcceptances, ...SUPERVISION_SIGN],
          back: '/supervision/acceptances',
        },
        loadComponent: () =>
          import('./pages/investment-handover-page/investment-handover-page').then(
            (m) => m.InvestmentHandoverPage,
          ),
      },
      {
        path: 'evaluations/new',
        canActivate: [permissionGuard],
        data: {
          permission: AppPermission.CreateSupervisionEvaluation,
          back: '/supervision/acceptances',
        },
        loadComponent: () =>
          import('./pages/evaluation-form-page/evaluation-form-page').then(
            (m) => m.EvaluationFormPage,
          ),
      },
      {
        path: 'evaluations/:id',
        canActivate: [permissionGuard],
        data: {
          anyPermission: [AppPermission.ViewSupervisionEvaluations, ...SUPERVISION_SIGN],
          back: '/supervision/acceptances',
        },
        loadComponent: () =>
          import('./pages/evaluation-page/evaluation-page').then((m) => m.EvaluationPage),
      },
      {
        path: 'evaluations/:id/edit',
        canActivate: [permissionGuard],
        data: {
          permission: AppPermission.EditSupervisionEvaluation,
          back: '/supervision/acceptances',
        },
        loadComponent: () =>
          import('./pages/evaluation-form-page/evaluation-form-page').then(
            (m) => m.EvaluationFormPage,
          ),
      },
      {
        path: 'price-matches/:id',
        canActivate: [permissionGuard],
        data: {
          anyPermission: [AppPermission.ViewSupervisionPriceMatches, ...SUPERVISION_SIGN],
          back: '/supervision/acceptances',
        },
        loadComponent: () =>
          import('./pages/price-match-page/price-match-page').then((m) => m.PriceMatchPage),
      },
      {
        path: 'price-matches/:id/lines',
        canActivate: [permissionGuard],
        data: {
          permission: AppPermission.EditSupervisionPriceMatch,
          back: '/supervision/acceptances',
        },
        loadComponent: () =>
          import('./pages/price-match-entry-page/price-match-entry-page').then(
            (m) => m.PriceMatchEntryPage,
          ),
      },
      {
        path: 'penalties/:id',
        canActivate: [permissionGuard],
        data: {
          anyPermission: [AppPermission.ViewSupervisionPenalties, ...SUPERVISION_SIGN],
          back: '/supervision/acceptances',
        },
        loadComponent: () => import('./pages/penalty-page/penalty-page').then((m) => m.PenaltyPage),
      },
      {
        path: 'contract-changes/:id',
        canActivate: [permissionGuard],
        data: {
          anyPermission: [AppPermission.ViewSupervisionContractChanges, ...SUPERVISION_SIGN],
          back: '/supervision/contracts',
        },
        loadComponent: () => import('./pages/change-page/change-page').then((m) => m.ChangePage),
      },
      {
        path: 'contract-annexes/:id',
        canActivate: [permissionGuard],
        data: {
          anyPermission: [AppPermission.ViewSupervisionContractChanges, ...SUPERVISION_SIGN],
          back: '/supervision/contracts',
        },
        loadComponent: () => import('./pages/annex-page/annex-page').then((m) => m.AnnexPage),
      },
      {
        path: 'warnings/:id',
        canActivate: [permissionGuard],
        data: {
          anyPermission: [AppPermission.ViewSupervisionWarnings, ...SUPERVISION_SIGN],
          back: '/supervision/contracts',
        },
        loadComponent: () => import('./pages/warning-page/warning-page').then((m) => m.WarningPage),
      },
      {
        path: 'approvals',
        canActivate: [permissionGuard],
        data: { anyPermission: SUPERVISION_SIGN },
        loadComponent: () =>
          import('./pages/approvals-page/approvals-page').then((m) => m.SupervisionApprovalsPage),
      },
      {
        path: 'visits',
        canActivate: [permissionGuard],
        data: { anyPermission: SUPERVISION_VISITS_VIEW },
        loadComponent: () => import('./pages/visits-page/visits-page').then((m) => m.VisitsPage),
      },
      {
        path: 'visits/:id',
        canActivate: [permissionGuard],
        data: { anyPermission: SUPERVISION_VISITS_VIEW, back: '/supervision/visits' },
        loadComponent: () => import('./pages/visit-page/visit-page').then((m) => m.VisitPage),
      },
      {
        path: 'visits/:id/results',
        canActivate: [permissionGuard],
        data: {
          anyPermission: [
            AppPermission.EditSupervisionVisit,
            AppPermission.EnterSupervisionVisitResults,
          ],
          back: '/supervision/visits',
        },
        loadComponent: () =>
          import('./pages/visit-results-page/visit-results-page').then((m) => m.VisitResultsPage),
      },
      {
        path: 'findings/:id',
        canActivate: [permissionGuard],
        data: { permission: AppPermission.ViewSupervisionVisits, back: '/supervision/visits' },
        loadComponent: () => import('./pages/finding-page/finding-page').then((m) => m.FindingPage),
      },
      {
        path: 'documents',
        canActivate: [permissionGuard],
        data: { anyPermission: SUPERVISION_DOCUMENTS_VIEW },
        loadComponent: () =>
          import('./pages/documents-page/documents-page').then((m) => m.DocumentsPage),
      },
      {
        path: 'documents/:id',
        canActivate: [permissionGuard],
        data: { anyPermission: SUPERVISION_DOCUMENT_READ, back: '/supervision/documents' },
        loadComponent: () =>
          import('./pages/document-page/document-page').then((m) => m.DocumentPage),
      },
      {
        path: 'quantities/:id',
        canActivate: [permissionGuard],
        data: {
          anyPermission: [AppPermission.ViewSupervisionQuantities, ...SUPERVISION_SIGN],
          back: '/supervision/documents',
        },
        loadComponent: () =>
          import('./pages/quantity-report-page/quantity-report-page').then(
            (m) => m.QuantityReportPage,
          ),
      },
      {
        path: 'quantities/:id/lines',
        canActivate: [permissionGuard],
        data: {
          permission: AppPermission.EditSupervisionQuantityReport,
          back: '/supervision/documents',
        },
        loadComponent: () =>
          import('./pages/quantity-entry-page/quantity-entry-page').then(
            (m) => m.QuantityEntryPage,
          ),
      },
      {
        path: 'materials/:id',
        canActivate: [permissionGuard],
        data: {
          anyPermission: [AppPermission.ViewSupervisionMaterials, ...SUPERVISION_SIGN],
          back: '/supervision/documents',
        },
        loadComponent: () =>
          import('./pages/material-report-page/material-report-page').then(
            (m) => m.MaterialReportPage,
          ),
      },
      {
        path: 'materials/:id/lines',
        canActivate: [permissionGuard],
        data: {
          permission: AppPermission.EditSupervisionMaterialReport,
          back: '/supervision/documents',
        },
        loadComponent: () =>
          import('./pages/material-entry-page/material-entry-page').then(
            (m) => m.MaterialEntryPage,
          ),
      },
      // وجهة الإشعارات: لا تحمل نوع الوثيقة، وصفحتها تقرؤه وتفتح صفحة نوعها
      { path: 'open/:id', redirectTo: 'documents/:id' },
      {
        path: 'contractors',
        canActivate: [permissionGuard],
        data: { permission: AppPermission.ViewSupervisionContractors },
        loadComponent: () =>
          import('./pages/contractors-page/contractors-page').then((m) => m.ContractorsPage),
      },
      {
        path: 'contractors/:id',
        canActivate: [permissionGuard],
        data: {
          permission: AppPermission.ViewSupervisionContractors,
          back: '/supervision/contractors',
        },
        loadComponent: () =>
          import('./pages/contractor-page/contractor-page').then((m) => m.ContractorPage),
      },
      {
        path: 'settings',
        canActivate: [permissionGuard],
        data: { anyPermission: SUPERVISION_SETTINGS_PAGE },
        loadComponent: () =>
          import('./pages/supervision-settings-page/supervision-settings-page').then(
            (m) => m.SupervisionSettingsPage,
          ),
      },
    ],
  },
];
