import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  ActivatedRouteSnapshot,
  provideRouter,
  Router,
  RouterStateSnapshot,
} from '@angular/router';
import { AuthService } from '@core/services/auth.service';
import { PERMISSION_DENIED_NOTICE, permissionGuard } from '@core/guards/permission.guard';
import { provideHttpClient } from '@angular/common/http';
import { vi } from 'vitest';

@Component({ template: '' })
class BlankPage {}

describe('Permission guard', () => {
  const notifyDenied = vi.fn();

  beforeEach(() => {
    notifyDenied.mockClear();
    const values = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
      removeItem: (key: string) => values.delete(key),
      clear: () => values.clear(),
    });
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'current', component: BlankPage },
          { path: 'profile', component: BlankPage },
          {
            path: 'users',
            component: BlankPage,
            canActivate: [permissionGuard],
            data: { permission: 'ViewUsers' },
          },
        ]),
        provideHttpClient(),
        { provide: PERMISSION_DENIED_NOTICE, useValue: notifyDenied },
      ],
    });
  });
  afterEach(() => vi.unstubAllGlobals());
  function run(permission?: string) {
    return TestBed.runInInjectionContext(() =>
      permissionGuard(
        { data: permission ? { permission } : {} } as ActivatedRouteSnapshot,
        {} as RouterStateSnapshot,
      ),
    );
  }
  function runAny(anyPermission: string[]) {
    return TestBed.runInInjectionContext(() =>
      permissionGuard(
        { data: { anyPermission } } as unknown as ActivatedRouteSnapshot,
        {} as RouterStateSnapshot,
      ),
    );
  }
  function login(role: string, permissions: string[] = []) {
    localStorage.setItem('ewms_token', 'test-only');
    TestBed.inject(AuthService).currentUser.set({
      role,
      permissions,
      fullName: 'Test',
      email: 'test@example.test',
      branchId: 1,
      departmentId: 2,
      officeId: 3,
      expiresAt: new Date(Date.now() + 60000).toISOString(),
    });
  }
  const url = (result: unknown) => TestBed.inject(Router).serializeUrl(result as any);

  it('redirects unauthenticated direct links to login', () => {
    expect(url(run('ViewUsers'))).toBe('/login');
    expect(notifyDenied).not.toHaveBeenCalled();
  });
  it('keeps the current page and shows a notice when the role lacks permission', async () => {
    login('رئيس قسم العمليات');
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/current');
    expect(await router.navigateByUrl('/users')).toBe(false);
    expect(router.url).toBe('/current');
    expect(notifyDenied).toHaveBeenCalledOnce();
    expect(runAny(['ApproveVacationFirst', 'ApproveVacationFinal'])).toBe(false);
    expect(notifyDenied).toHaveBeenCalledTimes(2);
  });
  it('shows a notice and falls back to the profile when a denied link is the first navigation', async () => {
    login('موظف');
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/users');
    expect(router.url).toBe('/profile');
    expect(notifyDenied).toHaveBeenCalledOnce();
  });
  it('allows any role that holds the permission (Role-Permission only)', () => {
    login('موظف', ['ViewOffices']);
    expect(run('ViewOffices')).toBe(true);
    expect(notifyDenied).not.toHaveBeenCalled();
  });
  it('vacation review needs either approval stage', () => {
    login('إداري الفرع', ['ApproveVacationFinal']);
    expect(runAny(['ApproveVacationFirst', 'ApproveVacationFinal'])).toBe(true);
  });
  it('a route without a declared permission is never open by default', () => {
    login('SuperAdmin', ['ViewUsers']);
    expect(url(run())).toBe('/profile');
  });
  it('rejects expired sessions', () => {
    login('SuperAdmin', ['ViewUsers']);
    TestBed.inject(AuthService).currentUser.update((u) => ({
      ...u!,
      expiresAt: '2000-01-01T00:00:00Z',
    }));
    expect(url(run('ViewUsers'))).toBe('/login');
  });
});
