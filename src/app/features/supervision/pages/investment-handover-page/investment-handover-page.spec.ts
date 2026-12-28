import { HandoverFormDialog } from '../../components/acceptance/handover-form-dialog';
import { handoverFixture } from '../../testing/handover-fixture';
import { supervisionTest } from '../../testing/supervision-testing';
import { InvestmentHandoverPage } from './investment-handover-page';

describe('InvestmentHandoverPage', () => {
  it('كل عمل في سطر، والمسلّم والمستلم، وتعديله من نافذته', () => {
    const t = supervisionTest({ id: 46 });
    const { text, el, button, fixture } = t.create(InvestmentHandoverPage);
    t.answer('SupervisionInvestmentHandovers/Get/46', handoverFixture());
    fixture.detectChanges();
    expect(text()).toContain('تسليم مرحلي');
    expect([...el.querySelectorAll('.works li')].map((x) => x.textContent)).toEqual([
      'الطابق الأرضي',
      'السور الخارجي',
    ]);
    expect(text()).toContain('مدير الاستثمار');
    button('تعديل')!.click();
    fixture.detectChanges();
    expect(el.querySelector('app-handover-form-dialog')).not.toBeNull();
  });
});

describe('HandoverFormDialog', () => {
  it('نوع التسليم والأعمال إلزامية', () => {
    const t = supervisionTest();
    const { c, fixture, text } = t.create(HandoverFormDialog, {
      contract: { id: 12, number: '15', title: 'الأعمال المدنية' },
    });
    c.form.patchValue({ documentDate: '2026-12-20', works: '  ' });
    c.save();
    fixture.detectChanges();
    t.http.expectNone((r) => r.method === 'POST');
    expect(text()).toContain('اختر: مرحلي أو نهائي');
    expect(text()).toContain('اكتب الأعمال المسلَّمة');
    c.form.patchValue({ isFinal: false, works: ' السور \n' });
    c.save();
    expect(t.sent('POST', 'SupervisionInvestmentHandovers/Create').request.body).toMatchObject({
      contractId: 12,
      isFinal: false,
      works: 'السور',
      receiverName: null,
      rowVersion: null,
    });
  });

  it('التعديل يملأ الحقول ويرسل نسختها', () => {
    const t = supervisionTest();
    const { c } = t.create(HandoverFormDialog, { record: handoverFixture() });
    c.save();
    expect(t.sent('PUT', 'SupervisionInvestmentHandovers/Update/46').request.body).toMatchObject({
      isFinal: false,
      receiverName: 'مدير الاستثمار',
      rowVersion: 'v1',
    });
  });
});
