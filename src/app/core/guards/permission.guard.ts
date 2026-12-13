import { inject, InjectionToken } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '@core/services/auth.service';
import { AppPermissionName } from '@core/constants/access';

export const PERMISSION_DENIED_NOTICE = new InjectionToken<() => void>('permission denied notice');

/**
 * حماية الصفحات بصلاحيات الدور فقط (Role-Permission، 2026-10-03) — لا أسماء أدوار ولا مناصب.
 * data.permission: صلاحية واحدة. data.anyPermission: تكفي واحدة من عدة صلاحيات
 * (مثل مراجعة الإجازات: الموافقة الأولى أو الاعتماد النهائي). الباكاند يطبّق حدّ كل صلاحية على السجلات.
 */
export const permissionGuard: CanActivateFn = (route) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  if (!auth.isAuthenticated()) return router.createUrlTree(['/login']);
  const permission = route.data['permission'] as AppPermissionName | undefined;
  const anyPermission = route.data['anyPermission'] as readonly AppPermissionName[] | undefined;
  const allowed = anyPermission
    ? auth.hasAnyPermission(anyPermission)
    : permission
      ? auth.hasPermission(permission)
      : false;
  if (allowed) return true;

  inject(PERMISSION_DENIED_NOTICE)();
  // عند فتح رابط مباشر قد لا توجد صفحة سابقة يبقى فيها المستخدم.
  return router.lastSuccessfulNavigation() ? false : router.createUrlTree(['/profile']);
};
