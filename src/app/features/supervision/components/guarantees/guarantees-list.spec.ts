import { paged, supervisionTest } from '../../testing/supervision-testing';
import { GuaranteesList } from './guarantees-list';

const GUARANTEE = {
  id: 5,
  contractId: 4,
  contractNumber: 'ع-1',
  contractTitle: 'كهرباء',
  contractorName: 'شركة',
  projectCode: 'P-1',
  kind: 2,
  kindName: 'نهائي',
  form: 1,
  formName: 'كفالة مصرفية',
  number: '77',
  bankName: 'التجاري',
  amount: 1000,
  currency: 1,
  issueDate: '2026-12-10T00:00:00',
  expiryDate: '2026-12-25T00:00:00',
  daysToExpiry: -3,
  expiringSoon: true,
  status: 1,
  statusName: 'محجوز',
  decisionDate: null,
  rowVersion: 'v1',
  canEdit: true,
  canAttach: true,
  canDelete: false,
  allowedStatuses: [2, 3],
  releaseNeedsReason: true,
};
const CONTRACT = {
  id: 4,
  title: 'كهرباء',
  currency: 1,
  finalGuaranteeRequired: 1500,
  finalGuaranteeHeld: 1000,
  finalGuaranteeExempt: false,
  canAddGuarantee: true,
};

describe('GuaranteesList', () => {
  function open(guarantee: object = {}) {
    const t = supervisionTest();
    const view = t.create(GuaranteesList, { contract: CONTRACT, heading: 'الكفالات' });
    t.answer('SupervisionGuarantees/GetAll', paged([{ ...GUARANTEE, ...guarantee }]));
    view.fixture.detectChanges();
    const show = () => {
      view.button('نهائي، كفالة مصرفية')!.click();
      view.fixture.detectChanges();
    };
    const submit = (selector: string) => {
      view.el
        .querySelector<HTMLFormElement>(`${selector} form`)!
        .dispatchEvent(new Event('submit'));
      view.fixture.detectChanges();
    };
    return { ...t, ...view, show, submit };
  }

  it('shows what is missing from the final guarantee, and one that ran out', () => {
    const { text } = open();
    expect(text()).toContain('المطلوب 1,500 $');
    expect(text()).toContain('انتهى منذ 3 أيام');
  });

  it('needs a date, and a reason while the contract is not finally accepted', () => {
    const { show, button, submit, http, text, fixture, sent, el } = open();
    show();
    button('إفراج')!.click();
    fixture.detectChanges();
    submit('app-guarantee-decision-dialog');
    http.expectNone((r) => r.method === 'PUT');
    expect(text()).toContain('أدخل تاريخ القرار');
    expect(text()).toContain('اكتب السبب');

    const dialog = fixture.debugElement.query(
      (n) => n.nativeElement === el.querySelector('app-guarantee-decision-dialog'),
    ).componentInstance;
    dialog.form.setValue({ date: '2026-12-20', reason: 'انتهت الأعمال' });
    submit('app-guarantee-decision-dialog');
    expect(sent('PUT', 'SupervisionGuarantees/Decide/5').request.body).toEqual({
      status: 2,
      date: '2026-12-20',
      reason: 'انتهت الأعمال',
      rowVersion: 'v1',
    });
  });

  it('undoes a decision with a reason and no date', () => {
    const { show, button, fixture, el } = open({ status: 2, allowedStatuses: [1] });
    show();
    expect(button('إفراج')).toBeUndefined();
    button('تراجع عن القرار')!.click();
    fixture.detectChanges();
    expect(el.querySelector('app-guarantee-decision-dialog app-date-input')).toBeNull();
  });

  it('names the bid instead of the contract, and keeps its guarantee initial', () => {
    const { show, button, text, fixture, el, submit, sent } = open({
      contractId: null,
      contractNumber: null,
      contractTitle: null,
      bidId: 8,
      tenderNumber: 'TN-26-0001',
      tenderTitle: 'توريد مولدات',
      kind: 1,
      canDelete: true,
    });
    show();
    expect(text()).toContain('العملية TN-26-0001');
    button('تعديل أو تمديد')!.click();
    fixture.detectChanges();
    expect(el.querySelector('app-guarantee-form-dialog [formControlName=kind]')).toBeNull();
    submit('app-guarantee-form-dialog');
    expect(sent('PUT', 'SupervisionGuarantees/Update/5').request.body).toMatchObject({
      contractId: null,
      bidId: 8,
      kind: 1,
    });
  });

  it('starts an addition from the missing amount, and sends an exemption without one', () => {
    const { button, fixture, el, submit, sent } = open();
    button('إضافة تأمين')!.click();
    fixture.detectChanges();
    const dialog = fixture.debugElement.query(
      (n) => n.nativeElement === el.querySelector('app-guarantee-form-dialog'),
    ).componentInstance;
    expect(dialog.form.value.amount).toBe(500);
    expect(dialog.form.controls.bankName.invalid).toBe(true);
    dialog.form.patchValue({ form: 4, issueDate: '2026-12-20', number: 'ك-3' });
    submit('app-guarantee-form-dialog');
    expect(sent('POST', 'SupervisionGuarantees/Create').request.body).toMatchObject({
      contractId: 4,
      form: 4,
      amount: 0,
      bankName: null,
    });
  });
});
