import { Routes } from '@angular/router';
import { permissionGuard } from '@core/guards/permission.guard';
import { AppPermission } from '@core/constants/access';

/** إعدادات النظام: كل صفحة بصلاحية العرض، وأزرار الإضافة/التعديل/الحذف كلٌّ بصلاحيته */
export const SYSTEM_SETTINGS_ROUTES: Routes = [
  {
    path: 'settings/welcome-messages',
    canActivate: [permissionGuard],
    data: { permission: AppPermission.ViewWelcomeMessages },
    loadComponent: () =>
      import('./pages/welcome-messages-page/welcome-messages-page').then(
        (m) => m.WelcomeMessagesPage,
      ),
  },
  {
    path: 'settings/workday',
    canActivate: [permissionGuard],
    data: { permission: AppPermission.ViewWorkdaySettings },
    loadComponent: () =>
      import('./pages/workday-settings-page/workday-settings-page').then(
        (m) => m.WorkdaySettingsPage,
      ),
  },
];
