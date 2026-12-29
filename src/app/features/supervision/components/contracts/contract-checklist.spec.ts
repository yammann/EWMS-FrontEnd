import { SupervisionContract } from '../../data-access/supervision.models';
import { supervisionTest } from '../../testing/supervision-testing';
import { ContractChecklist } from './contract-checklist';

const CONTRACT = { id: 4, rowVersion: 'v1' } as SupervisionContract;
const card = (over: object = {}) => ({
  contractId: 4,
  missing: 1,
  items: [
    { itemId: 1, text: 'التأمين النهائي', isAvailable: true, note: 'كفالة مصرفية' },
    { itemId: 2, text: 'براءة ذمة', isAvailable: null, note: null },
  ],
  rowVersion: 'v1',
  canEdit: true,
  ...over,
});

describe('ContractChecklist', () => {
  function open(over: object = {}) {
    const t = supervisionTest();
    const view = t.create(ContractChecklist, { contract: CONTRACT });
    t.answer('SupervisionContracts/Checklist/4', card(over));
    view.fixture.detectChanges();
    return { ...t, ...view };
  }

  it('fills the card before signing, sending only what was checked', () => {
    const { c, button, sent, fixture, text } = open();
    let saved = 0;
    c.saved.subscribe(() => saved++);
    button('تعبئة البطاقة')!.click();
    fixture.detectChanges();
    button('حفظ البطاقة')!.click();
    const request = sent('PUT', 'SupervisionContracts/Checklist/4');
    expect(request.request.body).toEqual({
      answers: [{ itemId: 1, isAvailable: true, note: 'كفالة مصرفية' }],
      rowVersion: 'v1',
    });
    request.flush(card({ rowVersion: 'v2' }));
    fixture.detectChanges();
    expect(saved).toBe(1);
    expect(text()).toContain('المتوفر 1 من 2');
    // إصدار العقد بعد الحفظ هو إصدار البطاقة نفسه: لا تُقرأ مرة ثانية
    fixture.componentRef.setInput('contract', { ...CONTRACT, rowVersion: 'v2' });
    fixture.detectChanges();
    expect(c.loading()).toBe(false);
  });

  it('is read only once the contract is signed', () => {
    expect(open({ canEdit: false }).button('تعبئة البطاقة')).toBeUndefined();
  });
});
