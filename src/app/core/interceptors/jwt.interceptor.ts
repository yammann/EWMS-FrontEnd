import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { AuthService } from '@core/services/auth.service';
import { CLIENT_ID, CLIENT_ID_HEADER } from '@core/services/client-id';
import { catchError, throwError } from 'rxjs';

export const jwtInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const token = auth.getToken();

  const isApi = req.url.startsWith('/api/');
  if (token && isApi) {
    req = req.clone({
      // معرّف التبويب: الخادم يعيده في بث «تغيّرت البيانات» فلا يعيد هذا التبويب التحميل مرتين
      setHeaders: { Authorization: `Bearer ${token}`, [CLIENT_ID_HEADER]: CLIENT_ID },
    });
  }

  return next(req).pipe(
    catchError((error) => {
      if (isApi && token && error.status === 401 && !req.url.endsWith('/Auth/login')) {
        auth.clearSession();
      }
      return throwError(() => error);
    }),
  );
};
