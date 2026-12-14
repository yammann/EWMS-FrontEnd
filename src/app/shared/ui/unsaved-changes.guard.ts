import { inject } from '@angular/core';
import type { CanDeactivateFn, Route } from '@angular/router';
import { ConfirmService } from './confirm.service';
import { hasUnsavedModal } from './modal';

/**
 * مغادرة الصفحة داخل التطبيق (زر الرجوع في المتصفح، الضغط على إشعار…) ونافذة فيها نموذج معدَّل لم يُحفظ:
 * يُسأل المستخدم قبل ضياع ما كتبه. إغلاق التبويب أو تحديثه يعالجه Modal نفسه (beforeunload).
 */
export const unsavedChangesGuard: CanDeactivateFn<unknown> = () =>
  !hasUnsavedModal() ||
  inject(ConfirmService).ask(
    'في النافذة المفتوحة تعديلات لم تُحفظ. إن غادرت الصفحة ستضيع.',
    'مغادرة دون حفظ',
    'تعديلات غير محفوظة',
  );

/** يضيف الحارس لكل صفحة في الشجرة (المسارات المتداخلة أيضاً)، ما عدا التحويلات */
export function withUnsavedChangesGuard(routes: Route[]): Route[] {
  return routes.map((route) => {
    if (route.redirectTo !== undefined) return route;
    const children = route.children && withUnsavedChangesGuard(route.children);
    const isPage = !!(route.component || route.loadComponent);
    return {
      ...route,
      ...(children && { children }),
      ...(isPage && { canDeactivate: [...(route.canDeactivate ?? []), unsavedChangesGuard] }),
    };
  });
}
