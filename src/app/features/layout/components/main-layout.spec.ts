import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router, provideRouter } from '@angular/router';
import { Component } from '@angular/core';
import { AuthService } from '@core/services/auth.service';
import { NotificationService } from '@core/services/notification.service';
import { MainLayout } from './main-layout';

@Component({ template: '' })
class Blank {}

describe('MainLayout — القائمة على الشاشات الصغيرة', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([{ path: '**', component: Blank }]),
      ],
    });
    // الإطار يبدأ اتصال SignalR عند إنشائه: لا خادم في الاختبار (رابط /hubs نسبي في jsdom يرمي رفضاً غير معالَج يظهر في ملفات أخرى)
    vi.spyOn(TestBed.inject(NotificationService), 'start').mockResolvedValue(undefined);
    TestBed.inject(AuthService).currentUser.set({
      role: 'x',
      permissions: ['ViewToDoLists', 'ViewHolidays'],
      fullName: 'تجربة',
      email: 't@e.test',
      branchId: null,
      departmentId: null,
      officeId: null,
      expiresAt: new Date(Date.now() + 60000).toISOString(),
    });
  });

  it('opens with the menu button, closes with Esc and after navigating', async () => {
    const f = TestBed.createComponent(MainLayout);
    const layout = f.componentInstance;
    layout.compact.set(true);
    await f.whenStable();
    const el: HTMLElement = f.nativeElement;
    const toggle = el.querySelector<HTMLButtonElement>('.menu-toggle')!;

    expect(el.querySelector('.shell')!.classList).not.toContain('menu-open');
    expect(toggle.getAttribute('aria-expanded')).toBe('false');

    toggle.click();
    await f.whenStable();
    expect(el.querySelector('.shell')!.classList).toContain('menu-open');
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    // عناوين الأقسام تظهر كعناوين (لا أزرار طي) على الشاشة الصغيرة
    expect(el.querySelector('.nav-heading')?.textContent).toContain('المهام');
    expect(el.querySelector('.nav-section')).toBeNull();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await f.whenStable();
    expect(layout.menuOpen()).toBe(false);

    layout.menuOpen.set(true);
    await f.whenStable();
    await TestBed.inject(Router).navigateByUrl('/todo-lists');
    await f.whenStable();
    expect(layout.menuOpen()).toBe(false);
  });

  it('shows how many supervision documents wait for my signature, also on the closed section', async () => {
    TestBed.inject(AuthService).currentUser.update((u) => ({
      ...u!,
      permissions: ['SignSupervisionAsFinance'],
    }));
    const f = TestBed.createComponent(MainLayout);
    TestBed.inject(HttpTestingController)
      .expectOne('/api/SupervisionApprovals/Pending?page=1&pageSize=1')
      .flush({ items: [], totalCount: 3, page: 1, pageSize: 1, totalPages: 3 });
    f.componentInstance.openSection.set(null);
    await f.whenStable();
    const el: HTMLElement = f.nativeElement;
    expect(el.querySelector('.nav-section .nav-badge')?.textContent).toBe('3');
    f.componentInstance.openSection.set('supervision');
    await f.whenStable();
    expect(el.querySelector('.nav-section .nav-badge')).toBeNull();
    const link = el.querySelector('a[href="/supervision/approvals"]')!;
    expect(link.getAttribute('aria-label')).toBe('بانتظار توقيعي، 3');
  });

  it('opens the report centre to a role that holds a single supervision report', async () => {
    TestBed.inject(AuthService).currentUser.update((u) => ({
      ...u!,
      permissions: ['ExportSupervisionStalledReport'],
    }));
    const f = TestBed.createComponent(MainLayout);
    f.componentInstance.openSection.set('reports');
    await f.whenStable();
    expect((f.nativeElement as HTMLElement).querySelector('a[href="/reports"]')).not.toBeNull();
  });

  it('collapsed: one section open at a time, remembered', async () => {
    const f = TestBed.createComponent(MainLayout);
    const layout = f.componentInstance;
    layout.collapsed.set(true);
    await f.whenStable();
    const el: HTMLElement = f.nativeElement;
    const buttons = () => [...el.querySelectorAll<HTMLButtonElement>('.rail-section')];
    expect(buttons().map((b) => b.getAttribute('aria-label'))).toEqual(['المهام', 'الإجازات']);
    expect(el.querySelectorAll('.rail-tray.closed').length).toBe(2);

    buttons()[0].click();
    await f.whenStable();
    expect(buttons()[0].getAttribute('aria-expanded')).toBe('true');
    buttons()[1].click();
    await f.whenStable();
    expect(buttons()[0].getAttribute('aria-expanded')).toBe('false');
    expect(buttons()[1].getAttribute('aria-expanded')).toBe('true');
    expect(layout.openSection()).toBe('vacations');
  });

  it('expanded: opening a section closes the other, and the open one closes on a second click', async () => {
    const f = TestBed.createComponent(MainLayout);
    const layout = f.componentInstance;
    layout.collapsed.set(false);
    layout.openSection.set(null);
    await f.whenStable();
    const el: HTMLElement = f.nativeElement;
    const buttons = () => [...el.querySelectorAll<HTMLButtonElement>('.nav-section')];
    const expanded = () => buttons().map((b) => b.getAttribute('aria-expanded'));
    expect(buttons().map((b) => b.textContent?.trim())).toEqual(['المهام', 'الإجازات']);
    expect(expanded()).toEqual(['false', 'false']);

    buttons()[0].click();
    await f.whenStable();
    expect(expanded()).toEqual(['true', 'false']);
    buttons()[1].click();
    await f.whenStable();
    expect(expanded()).toEqual(['false', 'true']);
    expect(el.querySelectorAll('.nav-group.closed').length).toBe(1);
    buttons()[1].click();
    await f.whenStable();
    expect(expanded()).toEqual(['false', 'false']);
  });
});
