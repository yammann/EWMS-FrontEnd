import { TestBed } from '@angular/core/testing';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { apiErrorInterceptor } from '@core/interceptors/api-error.interceptor';
import { AuthService } from '@core/services/auth.service';
import type { Department } from '@core/models/ewms.models';
import { DepartmentsPage } from './departments-page';

const department = (id: number, name: string) => ({
  id,
  name,
  description: '',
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

describe('الأقسام — الجدول والحالات الفارغة', () => {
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
      permissions: ['ViewDepartments', 'ViewBranches'],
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
    const fixture = TestBed.createComponent(DepartmentsPage);
    await settle(
      http,
      {
        '/api/Department/GetAll': list,
        '/api/Branches/GetAll': [{ id: 1, name: 'الفرع التقني', description: '' }],
      },
      () => fixture.whenStable(),
    );
    await fixture.whenStable();
    return { fixture, page: fixture.componentInstance, root: fixture.nativeElement as HTMLElement };
  }

  it('lists the departments in the table', async () => {
    const { root } = await open([department(1, 'العمليات'), department(2, 'الصيانة')]);
    expect(root.querySelectorAll('tbody tr').length).toBe(2);
    expect(root.querySelector('tbody')?.textContent).toContain('العمليات');
    expect(root.querySelector('.empty-state')).toBeNull();
  });

  it('shows the shared empty state when there are no departments', async () => {
    const { root } = await open([]);
    const empty = root.querySelector('app-empty-state .empty-state');
    expect(empty?.textContent).toContain('لا توجد أقسام');
    expect(empty?.getAttribute('role')).toBe('status');
  });

  it('says that nothing matches the search, keeping the list', async () => {
    const { fixture, page, root } = await open([department(1, 'العمليات')]);
    page.setSearch('لا يوجد');
    await fixture.whenStable();
    expect(root.querySelector('app-empty-state')?.textContent).toContain(
      'لا يطابق أي قسم «لا يوجد»',
    );
    expect(page.departments().length).toBe(1);
  });
});

describe('الأقسام — نوع القسم (2026-12-15)', () => {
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
      permissions: ['ViewDepartments', 'ViewBranches', 'EditDepartment'],
      fullName: 't',
      email: 't@e.test',
      branchId: null,
      departmentId: null,
      officeId: null,
      expiresAt: new Date(Date.now() + 60000).toISOString(),
    });
  });
  afterEach(() => http.verify());

  const pm: Department = { ...department(1, 'إدارة المشاريع'), kind: 2, kindName: 'مركزي إداري' };
  const ops: Department = { ...department(2, 'العمليات'), kind: null, kindName: 'عام' };

  async function open() {
    const fixture = TestBed.createComponent(DepartmentsPage);
    await settle(
      http,
      {
        '/api/Department/GetAll': [pm, ops],
        '/api/Branches/GetAll': [{ id: 1, name: 'الفرع التقني', description: '' }],
      },
      () => fixture.whenStable(),
    );
    await fixture.whenStable();
    return { fixture, page: fixture.componentInstance, root: fixture.nativeElement as HTMLElement };
  }

  it('shows the kind in the table, «عام» when it has none', async () => {
    const { root } = await open();
    const rows = root.querySelectorAll('tbody tr');
    expect(rows[0].textContent).toContain('مركزي إداري');
    expect(rows[1].textContent).toContain('عام');
  });

  it('filters by kind, 0 = general', async () => {
    const { page } = await open();
    page.setKindFilter('2');
    expect(page.filtered().map((d) => d.id)).toEqual([1]);
    page.setKindFilter('0');
    expect(page.filtered().map((d) => d.id)).toEqual([2]);
    page.setKindFilter('');
    expect(page.filtered().length).toBe(2);
  });

  it('always sends the current kind on edit, so renaming does not reset it to general', async () => {
    const { page } = await open();
    page.crud.openEdit(pm);
    page.form.controls.name.setValue('إدارة المشاريع والمكتب الفني');
    page.save();
    const req = http.expectOne('/api/Department/Update/1');
    expect((req.request.body as FormData).get('Kind')).toBe('2');
    req.flush(pm);
    await settle(http, { '/api/Department/GetAll': [pm, ops] }, () => Promise.resolve());
  });

  it('sends no kind for a general department (the server stores null)', async () => {
    const { page } = await open();
    page.crud.openEdit(ops);
    page.save();
    const req = http.expectOne('/api/Department/Update/2');
    expect((req.request.body as FormData).has('Kind')).toBe(false);
    req.flush(ops);
    await settle(http, { '/api/Department/GetAll': [pm, ops] }, () => Promise.resolve());
  });
});
