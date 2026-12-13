import { TestBed } from '@angular/core/testing';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { apiErrorInterceptor } from '@core/interceptors/api-error.interceptor';
import { AuthService } from '@core/services/auth.service';
import { BranchesPage } from './branches-page';

describe('الفروع — الجدول والحالة الفارغة', () => {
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
      permissions: ['ViewBranches'],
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
    const fixture = TestBed.createComponent(BranchesPage);
    await Promise.resolve(); // التحميل الأول في microtask
    http.expectOne('/api/Branches/GetAll').flush(list);
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  it('lists the branches in the table', async () => {
    const root = await open([
      { id: 1, name: 'فرع دمشق', description: '' },
      { id: 2, name: 'فرع حلب', description: '' },
    ]);
    expect(root.querySelectorAll('tbody tr').length).toBe(2);
    expect(root.querySelector('tbody')?.textContent).toContain('فرع حلب');
    expect(root.querySelector('.empty-state')).toBeNull();
  });

  it('shows the shared empty state when there are no branches', async () => {
    const root = await open([]);
    const empty = root.querySelector('app-empty-state .empty-state');
    expect(empty?.textContent).toContain('لا توجد فروع');
    expect(empty?.getAttribute('role')).toBe('status');
  });
});
