import { inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { liveReload } from '@core/services/live-reload';
import { NotificationService } from '@core/services/notification.service';

/**
 * تحديث اللوحة تلقائياً دون إعادة تحميل الصفحة: أي حفظ من أي مستخدم في الهيكل (liveReload 'org')، ووصول إشعارات
 * (changes$: الدفعة المتتابعة = تحميل واحد). يُستدعى في منشئ المكوّن (سياق الحقن)، والاشتراك يُلغى مع إغلاق اللوحة.
 */
export function refreshDashboard(load: () => void): void {
  liveReload('org', load);
  inject(NotificationService)
    .changes$.pipe(takeUntilDestroyed())
    .subscribe(() => load());
}

/** لوحة وحدة من الرابط (/dashboard/<وحدة>/:id): بلا معرّف هي «لوحتي». يُستدعى في منشئ المكوّن */
export function dashboardUnitId(changed: (id: number | null) => void): void {
  inject(ActivatedRoute)
    .paramMap.pipe(takeUntilDestroyed())
    .subscribe((p) => changed(p.get('id') ? Number(p.get('id')) : null));
}
