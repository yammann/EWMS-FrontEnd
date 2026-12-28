import { Routes } from '@angular/router';
import { AppPermission, SUPERVISION_SETTINGS_PAGE } from '@core/constants/access';
import { permissionGuard } from '@core/guards/permission.guard';

/**
 * فرع الإشراف الهندسي: المشاريع وعقودها وكفالاتها، ووثائقها وزياراتها، وسجل المقاولين، والإعدادات.
 * حدّ كل صلاحية «مشاريع فرعي» يطبّقه الخادم.
 */
export const SUPERVISION_ROUTES: Routes = [
  {
    path: 'supervision',
    children: [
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
