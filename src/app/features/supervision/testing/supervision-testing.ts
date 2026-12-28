import { Type, signal } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { AuthService } from '@core/services/auth.service';

/**
 * تجهيز اختبارات صفحات الإشراف: مستخدم بصلاحيات محددة (بلا تحديد = كلها إلا نظرة المؤسسة)، ورابط برقمه ومعاملاته،
 * وخادم وهمي تُجاب طلباته بمسارها.
 */
export function supervisionTest(
  options: { permissions?: string[]; id?: number; query?: Record<string, string> } = {},
) {
  const has = (p: string) =>
    options.permissions ? options.permissions.includes(p) : p !== 'ViewOrganizationDashboard';
  const params = new BehaviorSubject(convertToParamMap({ id: options.id ?? 1 }));
  const queryParams = new BehaviorSubject(convertToParamMap(options.query ?? {}));
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      provideRouter([]),
      {
        provide: AuthService,
        useValue: {
          getToken: () => 't',
          currentUser: signal({ id: 9, branchId: 1, fullName: 'مهندس' }),
          hasPermission: has,
          hasAnyPermission: (list: readonly string[]) => list.some(has),
        },
      },
      {
        provide: ActivatedRoute,
        useValue: {
          paramMap: params,
          queryParamMap: queryParams,
          snapshot: { paramMap: params.value, queryParamMap: queryParams.value },
        },
      },
    ],
  });
  const http = TestBed.inject(HttpTestingController);

  return {
    http,
    params,
    queryParams,
    create<T>(type: Type<T>, inputs: Record<string, unknown> = {}) {
      const fixture = TestBed.createComponent(type);
      for (const [name, value] of Object.entries(inputs))
        fixture.componentRef.setInput(name, value);
      fixture.detectChanges();
      const el = fixture.nativeElement as HTMLElement;
      return {
        fixture,
        c: fixture.componentInstance,
        el,
        text: () => (el.textContent ?? '').replace(/\s+/g, ' '),
        button: (label: string) =>
          [...el.querySelectorAll('button')].find((b) => b.textContent?.includes(label)),
      };
    },
    /** يجيب كل طلب GET معلَّق يبدأ مساره بهذا (بعد /api/)، ويعيد عددها */
    answer(url: string, body: object) {
      const found = http.match((r) => r.method === 'GET' && r.url.startsWith(`/api/${url}`));
      found.forEach((r) => r.flush(body));
      return found.length;
    },
    /** طلب الحفظ الوحيد إلى هذا المسار */
    sent(method: string, url: string) {
      return http.expectOne((r) => r.method === method && r.url === `/api/${url}`);
    },
  };
}

export const paged = <T>(items: T[], totalCount = items.length) => ({
  items,
  totalCount,
  page: 1,
  pageSize: 20,
  totalPages: Math.ceil(totalCount / 20),
});
