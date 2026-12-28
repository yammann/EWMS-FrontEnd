import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import type { Route } from '@angular/router';
import { MonthCalendar } from './month-calendar';
import { Modal, hasUnsavedModal } from './modal';
import { ConfirmService } from './confirm.service';
import { PageForm } from './page-form';
import { withUnsavedChangesGuard, unsavedChangesGuard } from './unsaved-changes.guard';
import { tabDayKey } from './calendar-day-nav';

describe('MonthCalendar keyboard', () => {
  const render = () => {
    const fixture = TestBed.createComponent(MonthCalendar);
    fixture.componentRef.setInput('events', []);
    fixture.detectChanges();
    document.body.appendChild(fixture.nativeElement);
    return fixture;
  };
  const days = (el: HTMLElement) => [...el.querySelectorAll<HTMLButtonElement>('button.num')];

  it('gives exactly one day a Tab stop: today', () => {
    const fixture = render();
    const tabbable = days(fixture.nativeElement).filter((b) => b.tabIndex === 0);
    expect(tabbable).toHaveLength(1);
    expect(tabbable[0].textContent?.trim()).toBe(String(new Date().getDate()));
  });

  it('arrows move focus between days (RTL: left is the next day, down is a week later)', () => {
    const fixture = render();
    const all = days(fixture.nativeElement);
    const start = all.findIndex((b) => b.tabIndex === 0);
    all[start].focus();
    all[start].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    expect(document.activeElement).toBe(all[start + 1]);
    all[start + 1].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    expect(document.activeElement).toBe(all[start + 8] ?? all[start + 1]);
    fixture.nativeElement.remove();
  });

  it('a day button selects the day and reports it as pressed', () => {
    const fixture = render();
    const day = days(fixture.nativeElement).find((b) => b.tabIndex === 0)!;
    day.click();
    fixture.detectChanges();
    expect(day.getAttribute('aria-pressed')).toBe('true');
    expect((fixture.nativeElement as HTMLElement).querySelector('.day')).not.toBeNull();
    fixture.nativeElement.remove();
  });

  it('tabDayKey prefers the focused, then the selected day, then today', () => {
    const cells = [
      { key: 'a', inMonth: false, today: false },
      { key: 'b', inMonth: true, today: false },
      { key: 'c', inMonth: true, today: true },
    ];
    expect(tabDayKey(cells, 'a', 'b')).toBe('a');
    expect(tabDayKey(cells, null, 'b')).toBe('b');
    expect(tabDayKey(cells, 'gone', null)).toBe('c');
  });
});

@Component({
  imports: [Modal, ReactiveFormsModule],
  template: `@if (open()) {
    <app-modal heading="نافذة"><form><input [formControl]="name"></form></app-modal>
  }`,
})
class Host {
  open = signal(true);
  name = new FormControl('');
}

describe('unsaved changes in a modal', () => {
  it('detects a dirty form, blocks unload, and stops counting once closed', () => {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    expect(hasUnsavedModal()).toBe(false);

    fixture.componentInstance.name.markAsDirty();
    fixture.detectChanges();
    expect(hasUnsavedModal()).toBe(true);
    const unload = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(unload);
    expect(unload.defaultPrevented).toBe(true);

    fixture.componentInstance.open.set(false);
    fixture.detectChanges();
    expect(hasUnsavedModal()).toBe(false);
  });

  const runGuard = () =>
    TestBed.runInInjectionContext(() =>
      unsavedChangesGuard(null, null!, null!, null!),
    ) as Promise<boolean>;

  it('lets navigation through when the dirty modal was closed just before it (save then navigate)', async () => {
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.name.markAsDirty();
    fixture.detectChanges();
    const confirm = TestBed.inject(ConfirmService);

    // كما في created(): إغلاق النافذة ثم الانتقال فوراً قبل أي رسم
    fixture.componentInstance.open.set(false);
    expect(hasUnsavedModal()).toBe(true);
    await expect(runGuard()).resolves.toBe(true);
    expect(confirm.current()).toBeNull();
  });

  it('still asks when the dirty modal stays open', async () => {
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.name.markAsDirty();
    fixture.detectChanges();
    const confirm = TestBed.inject(ConfirmService);

    const result = runGuard();
    await new Promise((resolve) => setTimeout(resolve));
    expect(confirm.current()?.title).toBe('تعديلات غير محفوظة');
    confirm.answer(false);
    await expect(result).resolves.toBe(false);
    fixture.destroy();
  });

  it('adds the guard to every page in the tree but not to redirects', () => {
    const page = () => Promise.resolve(class {});
    const routes = withUnsavedChangesGuard([
      { path: '', pathMatch: 'full', redirectTo: 'a' },
      { path: 'a', loadComponent: page },
      { path: 'b', children: [{ path: 'c', loadComponent: page }] },
    ]);
    const guards = (r?: Route) => r?.canDeactivate ?? [];
    expect(guards(routes[0])).toHaveLength(0);
    expect(guards(routes[1])).toContain(unsavedChangesGuard);
    expect(guards(routes[2])).toHaveLength(0);
    expect(guards(routes[2].children?.[0])).toContain(unsavedChangesGuard);
  });
});

@Component({
  imports: [PageForm, ReactiveFormsModule],
  template: `<form appPageForm [formGroup]="form"><input formControlName="name"></form>`,
})
class PageHost {
  form = new FormGroup({ name: new FormControl('') });
}

describe('unsaved changes in a full-page form', () => {
  it('asks before leaving, blocks unload, and stops after saving', async () => {
    const fixture = TestBed.createComponent(PageHost);
    fixture.detectChanges();
    const confirm = TestBed.inject(ConfirmService);
    const runGuard = () =>
      TestBed.runInInjectionContext(() =>
        unsavedChangesGuard(null, null!, null!, null!),
      ) as Promise<boolean>;
    await expect(runGuard()).resolves.toBe(true);

    const form = fixture.componentInstance.form;
    form.markAsDirty();
    const unload = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(unload);
    expect(unload.defaultPrevented).toBe(true);
    const asked = runGuard();
    await new Promise((resolve) => setTimeout(resolve));
    expect(confirm.current()?.message).toContain('في الصفحة تعديلات');
    confirm.answer(false);
    await expect(asked).resolves.toBe(false);

    form.markAsPristine();
    await expect(runGuard()).resolves.toBe(true);
    form.markAsDirty();
    fixture.destroy();
    await expect(runGuard()).resolves.toBe(true);
  });
});
