import { inject } from '@angular/core';
import type { CanDeactivateFn, Route } from '@angular/router';
import { ConfirmService } from './confirm.service';
import { hasUnsavedModal } from './modal';
import { hasUnsavedPageForm } from './open-page-forms';

/**
 * مغادرة الصفحة داخل التطبيق (زر الرجوع في المتصفح، الضغط على إشعار…) ونافذة فيها نموذج معدَّل لم يُحفظ:
 * يُسأل المستخدم قبل ضياع ما كتبه. وكذلك نموذج صفحة كاملة (`appPageForm`). إغلاق التبويب أو تحديثه يعالجه
 * Modal وPageForm نفساهما (beforeunload).
 *
 * بعد الحفظ تغلق الصفحة النافذة ثم تنتقل فوراً (مثل فتح الطلب المُنشأ)، والنافذة لا تُزال من DOM
 * إلا في دورة الرسم التالية (zoneless): يُنتظر حتى تنتهي تلك الدورة ثم يُعاد الفحص، فلا يُسأل عن تعديلات حُفظت.
 */
export const unsavedChangesGuard: CanDeactivateFn<unknown> = async () => {
  const confirm = inject(ConfirmService);
  if (hasUnsavedPageForm())
    return confirm.ask(
      'في الصفحة تعديلات لم تُحفظ. إن غادرتها ستضيع.',
      'مغادرة دون حفظ',
      'تعديلات غير محفوظة',
    );
  if (!hasUnsavedModal()) return true;
  // رسم Angular المجدول عند إغلاق النافذة سبق هذا المؤقت، فيكون قد نُفّذ حين يعمل
  await new Promise((resolve) => setTimeout(resolve));
  return (
    !hasUnsavedModal() ||
    confirm.ask(
      'في النافذة المفتوحة تعديلات لم تُحفظ. إن غادرت الصفحة ستضيع.',
      'مغادرة دون حفظ',
      'تعديلات غير محفوظة',
    )
  );
};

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
