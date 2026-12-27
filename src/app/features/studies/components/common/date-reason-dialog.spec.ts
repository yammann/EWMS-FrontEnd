import { TestBed } from '@angular/core/testing';
import { DateReason, StudyDateReasonDialog } from './date-reason-dialog';

function open(inputs: Record<string, unknown>) {
  const fixture = TestBed.createComponent(StudyDateReasonDialog);
  fixture.componentRef.setInput('heading', 'تعديل نهاية المشروع');
  for (const [key, value] of Object.entries(inputs)) fixture.componentRef.setInput(key, value);
  fixture.detectChanges();
  const dialog = fixture.componentInstance;
  const sent: DateReason[] = [];
  dialog.submitted.subscribe((v) => sent.push(v));
  return { dialog, sent, fixture };
}

describe('StudyDateReasonDialog (تاريخ جديد وسببه)', () => {
  it('starts from the current end and needs both a different date and a reason', () => {
    const { dialog, sent } = open({
      current: '2026-12-01T00:00:00',
      min: '2026-01-10T00:00:00',
    });
    expect(dialog.form.controls.date.value).toBe('2026-12-01');
    dialog.form.controls.reason.setValue('  تأخر المسح ');
    dialog.send();
    expect(sent).toEqual([]);

    dialog.form.controls.date.setValue('2026-01-09');
    expect(dialog.form.controls.date.hasError('early')).toBe(true);
    dialog.form.controls.date.setValue('2026-01-10');
    expect(dialog.form.valid).toBe(true);
    dialog.form.controls.reason.setValue('   ');
    expect(dialog.form.valid).toBe(false);
    dialog.form.controls.reason.setValue('  تأخر المسح ');
    dialog.send();
    expect(sent).toEqual([{ date: '2026-01-10', reason: 'تأخر المسح' }]);
  });

  it('is empty for a new version, and says which earliest date is accepted', () => {
    const { dialog, fixture } = open({ min: '2026-12-26T00:00:00', minError: 'لا تسبق اليوم' });
    expect(dialog.form.controls.date.value).toBe('');
    const field = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>(
      'input[type="date"]',
    )!;
    expect(field.min).toBe('2026-12-26');
    field.value = '2026-12-25';
    field.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('لا تسبق اليوم (2026/12/26)');
  });

  it('does not send twice while busy', () => {
    const { dialog, sent } = open({ current: '2026-12-01', busy: true });
    dialog.form.setValue({ date: '2027-01-01', reason: 'سبب' });
    dialog.send();
    expect(sent).toEqual([]);
  });
});
