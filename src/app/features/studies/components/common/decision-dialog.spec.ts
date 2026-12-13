import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { StudyApprovalsService } from '../../data-access/study-approvals.service';
import { StudyDecisionDialog } from './decision-dialog';

function setup(blocked: string | null) {
  const decide = vi.fn(() => of({}));
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [{ provide: StudyApprovalsService, useValue: { decide } }],
  });
  const fixture = TestBed.createComponent(StudyDecisionDialog);
  fixture.componentRef.setInput('approval', { id: 7, signerRoleName: 'التخطيط وإدارة المشاريع' });
  fixture.componentRef.setInput('blocked', blocked);
  fixture.detectChanges();
  return { fixture, decide };
}

describe('StudyDecisionDialog', () => {
  it('offers approval normally', () => {
    const { fixture } = setup(null);
    const c = fixture.componentInstance;
    expect(c.form.controls.decision.value).toBe(2);
    expect(c.valid()).toBe(true);
    const radios = [
      ...(fixture.nativeElement as HTMLElement).querySelectorAll<HTMLInputElement>(
        'input[type=radio]',
      ),
    ];
    expect(radios.every((r) => !r.disabled)).toBe(true);
  });

  it('when approving is blocked, shows the reason and leaves only rejection', () => {
    const { fixture, decide } = setup('أكمل جزء التخطيط وإدارة المشاريع قبل التوقيع: المدة');
    const c = fixture.componentInstance;
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.alert-warning')?.textContent).toContain('أكمل جزء التخطيط');
    expect(c.form.controls.decision.value).toBe(4);
    const radios = [...el.querySelectorAll<HTMLInputElement>('input[type=radio]')];
    expect(radios.filter((r) => r.disabled).length).toBe(2);

    c.form.controls.decision.setValue(2);
    expect(c.valid()).toBe(false);
    c.form.controls.decision.setValue(4);
    c.form.controls.note.setValue('أعيدوا كتابة المدة');
    expect(c.valid()).toBe(true);
    c.save();
    expect(decide).toHaveBeenCalledWith(7, { decision: 4, note: 'أعيدوا كتابة المدة' });
  });
});
