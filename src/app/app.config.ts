import { ApplicationConfig, inject, provideZonelessChangeDetection } from '@angular/core';
import { provideRouter, withPreloading } from '@angular/router';
import { PermissionPreloadStrategy } from '@core/routing/permission-preload.strategy';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { routes } from './app.routes';
import { jwtInterceptor } from '@core/interceptors/jwt.interceptor';
import { apiErrorInterceptor } from '@core/interceptors/api-error.interceptor';
import { PERMISSION_DENIED_NOTICE } from '@core/guards/permission.guard';
import { ToastService } from '@shared/ui/toast.service';

export const appConfig: ApplicationConfig = {
  providers: [
    provideZonelessChangeDetection(),
    // الصفحات تُحمَّل عند الطلب، ثم تُجلب في الخلفية الصفحاتُ المسموحة للمستخدم فقط (تنقّل فوري بلا إهدار نطاق)
    provideRouter(routes, withPreloading(PermissionPreloadStrategy)),
    {
      provide: PERMISSION_DENIED_NOTICE,
      useFactory: () => {
        const toast = inject(ToastService);
        return () => toast.error('ليس لديك صلاحية لعرض هذه الصفحة');
      },
    },
    provideHttpClient(withInterceptors([jwtInterceptor, apiErrorInterceptor])),
  ],
};
