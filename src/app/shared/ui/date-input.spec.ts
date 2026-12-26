import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { isBeforeAppMinDate } from '@core/constants/dates';
import { DateInput } from './date-input';

@Component({
  imports: [DateInput, ReactiveFormsModule],
  template: `
    <app-date-input [formControl]="ctrl" />
    <app-date-input #f [value]="from()" (change)="changes.push($event); from.set(f.value)" aria-label="من تاريخ" />
    <app-date-input [min]="later()" />
    <app-date-input [min]="earlier()" />
    <app-date-input type="datetime-local" />`,
})
class Host {
  ctrl = new FormControl<string | null>('2025-03-01');
  from = signal('2026-01-01');
  changes: string[] = [];
  later = signal('2026-05-01');
  earlier = signal('2020-01-01');
}

const inputs = (el: HTMLElement) => [
  ...el.querySelectorAll<HTMLInputElement>('app-date-input input'),
];

/** كتابة قيمة في الحقل كما يفعل المستخدم: input ثم change ثم مغادرة الحقل */
function type(el: HTMLInputElement, value: string, blur = true) {
  el.dispatchEvent(new FocusEvent('focus'));
  el.value = value;
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
  if (blur) el.dispatchEvent(new FocusEvent('blur'));
}

describe('isBeforeAppMinDate', () => {
  it('compares the date part with 2024-12-08 and ignores empty values', () => {
    expect(isBeforeAppMinDate('2024-12-07')).toBe(true);
    expect(isBeforeAppMinDate('0002-01-01')).toBe(true);
    expect(isBeforeAppMinDate('2024-12-07T23:59')).toBe(true);
    expect(isBeforeAppMinDate('2024-12-08')).toBe(false);
    expect(isBeforeAppMinDate('2024-12-08T00:00')).toBe(false);
    expect(isBeforeAppMinDate('2026-01-01')).toBe(false);
    expect(isBeforeAppMinDate('')).toBe(false);
    expect(isBeforeAppMinDate(null)).toBe(false);
  });
});

describe('DateInput', () => {
  it('limits the picker to 2024-12-08 unless the field has a later min', async () => {
    const f = TestBed.createComponent(Host);
    await f.whenStable();
    const [form, plain, later, earlier, dateTime] = inputs(f.nativeElement);
    expect(form.type).toBe('date');
    expect(form.min).toBe('2024-12-08');
    expect(plain.min).toBe('2024-12-08');
    expect(later.min).toBe('2026-05-01');
    expect(earlier.min).toBe('2024-12-08');
    expect(dateTime.type).toBe('datetime-local');
    expect(dateTime.min).toBe('2024-12-08T00:00');
  });

  it('moves aria-label to the inner input', async () => {
    const f = TestBed.createComponent(Host);
    await f.whenStable();
    const host = f.nativeElement.querySelectorAll('app-date-input')[1] as HTMLElement;
    expect(host.hasAttribute('aria-label')).toBe(false);
    expect(host.querySelector('input')!.getAttribute('aria-label')).toBe('من تاريخ');
  });

  it('with a form: shows the value, and an older typed date makes the control invalid with a message', async () => {
    const f = TestBed.createComponent(Host);
    await f.whenStable();
    const host = f.componentInstance;
    const [form] = inputs(f.nativeElement);
    expect(form.value).toBe('2025-03-01');

    type(form, '2024-01-15');
    await f.whenStable();
    expect(host.ctrl.value).toBe('2024-01-15');
    expect(host.ctrl.hasError('appMinDate')).toBe(true);
    expect(form.value).toBe('2024-01-15');
    expect(form.getAttribute('aria-invalid')).toBe('true');
    expect(f.nativeElement.querySelector('.form-error')?.textContent).toContain('2024/12/08');

    type(form, '2024-12-08');
    await f.whenStable();
    expect(host.ctrl.valid).toBe(true);
    expect(f.nativeElement.querySelector('.form-error')).toBeNull();
  });

  it('with a form: hides the message while typing (the year passes through 0002…)', async () => {
    const f = TestBed.createComponent(Host);
    await f.whenStable();
    const [form] = inputs(f.nativeElement);
    type(form, '0002-03-01', false);
    await f.whenStable();
    expect(f.componentInstance.ctrl.invalid).toBe(true);
    expect(f.nativeElement.querySelector('.form-error')).toBeNull();
  });

  it('without a form: emits (change) for allowed dates and reverts an older date on blur', async () => {
    const f = TestBed.createComponent(Host);
    await f.whenStable();
    const host = f.componentInstance;
    const [, plain] = inputs(f.nativeElement);
    expect(plain.value).toBe('2026-01-01');

    type(plain, '2025-06-10');
    await f.whenStable();
    expect(host.changes).toEqual(['2025-06-10']);
    expect(host.from()).toBe('2025-06-10');

    type(plain, '2023-06-10');
    await f.whenStable();
    expect(host.changes).toEqual(['2025-06-10']);
    expect(host.from()).toBe('2025-06-10');
    expect(plain.value).toBe('2025-06-10');
    expect(f.nativeElement.querySelector('.form-error')).toBeNull();
  });

  it('does not let the native change event reach the host listener twice', async () => {
    const f = TestBed.createComponent(Host);
    await f.whenStable();
    const [, plain] = inputs(f.nativeElement);
    type(plain, '2025-07-01');
    await f.whenStable();
    expect(f.componentInstance.changes).toEqual(['2025-07-01']);
  });
});
