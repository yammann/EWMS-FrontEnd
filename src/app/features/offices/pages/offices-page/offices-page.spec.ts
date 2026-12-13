import { TestBed } from '@angular/core/testing';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { apiErrorInterceptor } from '@core/interceptors/api-error.interceptor';
import { AuthService } from '@core/services/auth.service';
import { OfficesPage } from './offices-page';

const office = (id: number, name: string) => ({
  id,
  name,
  description: '',
  departmentId: 2,
  departmentName: 'العمليات',
  branchId: 1,
  branchName: 'الفرع التقني',
});

/** يجيب كل طلب معلّق بحسب مساره حتى لا يبقى شيء (الصفحة تطلب قوائمها على دفعات) */
async function settle(
  http: HttpTestingController,
  data: Record<string, unknown>,
  stable: () => Promise<unknown>,
) {
  await Promise.resolve();
  for (let i = 0; i < 5; i++) {
    const pending = http.match(() => true);
    if (!pending.length) break;
    for (const r of pending) r.flush(data[r.request.url] ?? []);
    await stable();
  }
}

describe('المكاتب — الجدول والحالات الفارغة', () => {
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([apiErrorInterceptor])),
        provideHttpClientTesting(),
        provideRouter([]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(AuthService).currentUser.set({
      role: 'x',
      permissions: ['ViewOffices', 'ViewDepartments'],
      fullName: 't',
      email: 't@e.test',
      branchId: null,
      departmentId: null,
      officeId: null,
      expiresAt: new Date(Date.now() + 60000).toISOString(),
    });
  });
  afterEach(() => http.verify());

  async function open(list: unknown[]) {
    const fixture = TestBed.createComponent(OfficesPage);
    await settle(
      http,
      {
        '/api/Offices/GetAll': list,
        '/api/Department/GetAll': [
          { id: 2, name: 'العمليات', description: '', branchId: 1, branchName: 'الفرع التقني' },
        ],
      },
      () => fixture.whenStable(),
    );
    await fixture.whenStable();
    return { fixture, page: fixture.componentInstance, root: fixture.nativeElement as HTMLElement };
  }

  it('lists the offices in the table', async () => {
    const { root } = await open([office(1, 'مكتب الديوان'), office(2, 'مكتب الأرشيف')]);
    expect(root.querySelectorAll('tbody tr').length).toBe(2);
    expect(root.querySelector('tbody')?.textContent).toContain('مكتب الديوان');
    expect(root.querySelector('.empty-state')).toBeNull();
  });

  it('shows the shared empty state when there are no offices', async () => {
    const { root } = await open([]);
    const empty = root.querySelector('app-empty-state .empty-state');
    expect(empty?.textContent).toContain('لا توجد مكاتب');
    expect(empty?.getAttribute('role')).toBe('status');
  });

  it('says that nothing matches the search, keeping the list', async () => {
    const { fixture, page, root } = await open([office(1, 'مكتب الديوان')]);
    page.setSearch('لا يوجد');
    await fixture.whenStable();
    expect(root.querySelector('app-empty-state')?.textContent).toContain(
      'لا يطابق أي مكتب «لا يوجد»',
    );
    expect(page.items().length).toBe(1);
  });
});
