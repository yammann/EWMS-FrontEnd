import { TestBed } from '@angular/core/testing';
import { ContractStepper } from './contract-stepper';

describe('ContractStepper', () => {
  function states(contract: object) {
    const fixture = TestBed.createComponent(ContractStepper);
    fixture.componentRef.setInput('contract', {
      contractDate: null,
      certifiedDate: null,
      commencementDate: null,
      actualEndDate: null,
      statusName: '',
      ...contract,
    });
    fixture.detectChanges();
    return fixture.componentInstance.steps().map((s) => `${s.label}:${s.state}`);
  }

  it('starts at preparation', () => {
    expect(states({ status: 1 }).slice(0, 2)).toEqual(['إعداد:current', 'توقيع:next']);
  });

  it('waits for commencement after certification', () => {
    expect(states({ status: 3 })).toEqual([
      'إعداد:done',
      'توقيع:done',
      'تصديق:done',
      'مباشرة:current',
      'انتهاء الأعمال:next',
      'استلام مؤقت:next',
      'استلام نهائي:next',
    ]);
  });

  it('keeps the last step open until the final acceptance', () => {
    expect(states({ status: 6 }).slice(-2)).toEqual(['استلام مؤقت:done', 'استلام نهائي:current']);
    expect(states({ status: 7 }).at(-1)).toBe('استلام نهائي:done');
  });

  it('stops a terminated contract after the last step it reached', () => {
    const contract = { status: 8, statusName: 'مفسوخ', contractDate: '2026-12-10' };
    expect(states(contract)).toEqual(['إعداد:done', 'توقيع:done', 'مفسوخ:stopped']);
  });
});
