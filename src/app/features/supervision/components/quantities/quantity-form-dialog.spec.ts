import { supervisionTest } from '../../testing/supervision-testing';
import { quantityFixture } from '../../testing/report-fixtures';
import { QuantityFormDialog } from './quantity-form-dialog';

describe('QuantityFormDialog', () => {
  const contract = { id: 12, number: '15', title: 'الأعمال المدنية', branchId: 1 };

  it('طريقة الكميات خياران ظاهران، والمحضر يُنشأ بلا أسطر', () => {
    const { create, sent } = supervisionTest();
    const { c, el } = create(QuantityFormDialog, { contract });
    const choices = [...el.querySelectorAll<HTMLInputElement>('.choice input')];
    expect(choices).toHaveLength(2);
    choices[1].click();
    c.form.patchValue({
      documentDate: '2026-12-26',
      periodFrom: '2026-12-01',
      periodTo: '2026-12-25',
    });
    c.save();
    expect(sent('POST', 'SupervisionQuantityReports/Create').request.body).toMatchObject({
      contractId: 12,
      source: 2,
      isCumulative: true,
      stageNumber: null,
      lines: null,
      rowVersion: null,
    });
  });

  it('نهاية الفترة لا تسبق بدايتها', () => {
    const { create, http } = supervisionTest();
    const { c, fixture, text } = create(QuantityFormDialog, { contract });
    c.form.patchValue({
      documentDate: '2026-12-26',
      periodFrom: '2026-12-25',
      periodTo: '2026-12-01',
    });
    c.save();
    fixture.detectChanges();
    http.expectNone((r) => r.method === 'POST');
    expect(text()).toContain('نهاية الفترة قبل بدايتها');
  });

  it('تعديل البيانات لا يمس الكميات', () => {
    const { create, sent } = supervisionTest();
    const { c } = create(QuantityFormDialog, { report: quantityFixture() });
    c.save();
    expect(sent('PUT', 'SupervisionQuantityReports/Update/340').request.body).toMatchObject({
      stageNumber: 2,
      progressPercent: 30,
      people: [{ userId: 54, title: 'فريق الإشراف' }],
      lines: null,
      rowVersion: 'v1',
    });
  });
});
