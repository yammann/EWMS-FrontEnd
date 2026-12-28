import { supervisionTest } from '../../testing/supervision-testing';
import { materialFixture } from '../../testing/report-fixtures';
import { MaterialFormDialog } from './material-form-dialog';

describe('MaterialFormDialog', () => {
  it('الفارغ يُرسل null، والمواد لا تُمس', () => {
    const { create, sent } = supervisionTest();
    const { c } = create(MaterialFormDialog, { report: materialFixture() });
    c.form.patchValue({ receivedByName: '  ', receivedDate: '' });
    c.save();
    expect(sent('PUT', 'SupervisionMaterialReports/Update/340').request.body).toMatchObject({
      warehouseName: 'المستودع المركزي',
      receivedByName: null,
      receivedDate: null,
      withdrawalReportDate: '2026-12-22',
      quantityReportId: 340,
      lines: null,
      rowVersion: 'v1',
    });
  });

  it('مطابقة الاستلام تُوقَّع في النظام: بلا أسماء ولا مصدر', () => {
    const { create, sent } = supervisionTest();
    const { c, el, text } = create(MaterialFormDialog, {
      kind: 44,
      contract: { id: 12, number: '15', title: 'الأعمال المدنية' },
    });
    expect(el.querySelector('app-people-fields')).toBeNull();
    expect(text()).not.toContain('المصدر');
    c.form.patchValue({ documentDate: '2026-12-26', summary: 'لم تُسحب مواد' });
    c.save();
    expect(sent('POST', 'SupervisionMaterialReports/Create').request.body).toMatchObject({
      kind: 44,
      contractId: 12,
      source: 1,
      people: null,
      summary: 'لم تُسحب مواد',
    });
  });

  it('محضر الحصر يُبحث عنه في العقد نفسه', () => {
    const { create, http } = supervisionTest();
    const { c } = create(MaterialFormDialog, { report: materialFixture() });
    c.findReports('P04').subscribe();
    const url = http.expectOne((r) => r.url.startsWith('/api/SupervisionQuantityReports/GetAll'))
      .request.urlWithParams;
    expect(url).toContain('contractId=12');
    expect(url).toContain('search=P04');
  });
});
