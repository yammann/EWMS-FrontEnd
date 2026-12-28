import { supervisionTest } from '../../testing/supervision-testing';
import { materialFixture } from '../../testing/report-fixtures';
import { MaterialReportPage } from './material-report-page';

describe('MaterialReportPage', () => {
  function open(permissions?: string[]) {
    const t = supervisionTest({ id: 340, permissions });
    const view = t.create(MaterialReportPage);
    t.answer('SupervisionMaterialReports/Get/340', materialFixture());
    view.fixture.detectChanges();
    return view;
  }

  it('الفرق وقيمته ومجموعها، والسعر بلا عملة', () => {
    const { text, el } = open();
    expect(text()).toContain('مواد فيها فرق: 1');
    expect(el.querySelector('tfoot')!.textContent).toContain('325');
    expect(el.querySelector('table')!.textContent).not.toMatch(/\$|ل\.س/);
    expect(el.querySelector('a[href="/supervision/quantities/340"]')).not.toBeNull();
  });

  it('رقم المحضر المرجعي نص عمن لا يعرض محاضر الحصر', () => {
    const { el, text } = open(['ViewSupervisionMaterials']);
    expect(text()).toContain('P04-26-0002');
    expect(el.querySelector('a[href="/supervision/quantities/340"]')).toBeNull();
  });
});
