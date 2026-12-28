import { firstValueFrom } from 'rxjs';
import { supervisionTest } from '../../testing/supervision-testing';
import { ContractFormPage } from './contract-form-page';

const TERMS = {
  dailyPenaltyPercent: 0.1,
  penaltyDoublesEveryDays: null,
  penaltyCapPercent: 20,
  maxDelayDays: null,
  finalGuaranteePercent: 10,
  retentionPercent: 5,
  changeLimitPercent: 25,
  warrantyMonths: 12,
};
const PROJECT = {
  id: 7,
  branchId: 1,
  code: 'P-7',
  name: 'جسر',
  statusName: 'جارٍ',
  currentBoqId: 3,
  canAddContract: true,
};
const boqItem = {
  id: 18,
  code: 'A1',
  section: null,
  description: 'حفر',
  unit: 'م3',
  quantity: 100,
  contractedQuantity: 30,
};

describe('ContractFormPage', () => {
  function create() {
    const t = supervisionTest({ id: 0, query: { project: '7' } });
    const view = t.create(ContractFormPage);
    t.answer('SupervisionProjects/Get/7', PROJECT);
    t.answer('SupervisionSettings/Get', { terms: TERMS });
    view.fixture.detectChanges();
    view.c.form.patchValue({ contractorId: 4, title: ' كهرباء ', durationDays: 120 });
    return { ...t, ...view };
  }

  it('starts from the branch terms and sends the sum of items as null', () => {
    const { c, sent } = create();
    c.addFromBoq([boqItem as never]);
    c.addPrivate();
    const [linked, own] = c.items.array.controls;
    expect(linked!.value.quantity).toBe(70);
    linked!.patchValue({ quantity: 0.5, unitPrice: 100 });
    own!.patchValue({
      code: 'خ-1',
      description: 'بند خاص',
      unit: 'عدد',
      quantity: 2,
      unitPrice: 50,
    });
    expect(c.total()).toBe(150);
    c.save();
    const body = sent('POST', 'SupervisionContracts/Create').request.body;
    expect(body).toMatchObject({
      projectId: 7,
      title: 'كهرباء',
      value: null,
      terms: TERMS,
      number: null,
    });
    expect(body.items).toEqual([
      { id: null, boqItemId: 18, quantity: 0.5, unitPrice: 100 },
      {
        id: null,
        boqItemId: null,
        code: 'خ-1',
        description: 'بند خاص',
        unit: 'عدد',
        quantity: 2,
        unitPrice: 50,
      },
    ]);
  });

  it('needs a written value for a contract without items', () => {
    const { c, http, sent, fixture, text } = create();
    c.save();
    fixture.detectChanges();
    http.expectNone((r) => r.method === 'POST');
    expect(text()).toContain('اكتب قيمة أكبر من صفر');
    c.form.controls.value.setValue(9000);
    c.save();
    expect(sent('POST', 'SupervisionContracts/Create').request.body).toMatchObject({
      value: 9000,
      items: [],
    });
  });

  it('warns when the item with other contracts goes beyond the bill, without blocking', () => {
    const { c } = create();
    c.addFromBoq([boqItem as never]);
    const row = c.items.array.controls[0]!;
    row.patchValue({ quantity: 80 });
    expect(c.excess(row)).toBe(10);
    expect(row.controls.quantity.valid).toBe(true);
  });

  it('shows an ineligible contractor disabled with the reason', async () => {
    const { c, http } = create();
    const found = firstValueFrom(c.findContractors('بناء'));
    http
      .expectOne((r) => r.url.startsWith('/api/SupervisionContractors/Options'))
      .flush([
        {
          id: 5,
          name: 'أحمد',
          companyName: null,
          isEligible: false,
          statusName: 'محروم',
          statusReason: 'تأخر',
          warnings: [],
        },
      ]);
    expect(await found).toEqual([{ value: 5, label: 'أحمد', disabled: true, hint: 'محروم: تأخر' }]);
  });

  it('sends every saved item with its id on edit, and keeps a written value', () => {
    const t = supervisionTest({ id: 4 });
    const { c } = t.create(ContractFormPage);
    t.answer('SupervisionContracts/Get/4', {
      id: 4,
      projectId: 7,
      contractorId: 9,
      contractorName: 'شركة',
      number: '1',
      title: 'عقد',
      scope: null,
      currency: 2,
      usdToSypRate: null,
      value: 500,
      itemsTotal: 450,
      durationDays: 30,
      paymentTerms: null,
      terms: TERMS,
      canEdit: true,
      rowVersion: 'v2',
      items: [
        {
          id: 61,
          boqItemId: 18,
          code: 'A1',
          description: 'حفر',
          unit: 'م3',
          quantity: 45,
          unitPrice: 10,
          boqQuantity: 100,
          otherContractsQuantity: 0,
        },
      ],
    });
    expect(c.form.dirty).toBe(false);
    c.save();
    expect(t.sent('PUT', 'SupervisionContracts/Update/4').request.body).toMatchObject({
      value: 500,
      rowVersion: 'v2',
      items: [{ id: 61, boqItemId: 18, quantity: 45, unitPrice: 10 }],
    });
  });
});
