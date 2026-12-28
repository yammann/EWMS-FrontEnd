import { paged, supervisionTest } from '../../testing/supervision-testing';
import { materialFixture } from '../../testing/report-fixtures';
import { MaterialsList } from './materials-list';

describe('MaterialsList', () => {
  it('الفروق بعددها وقيمتها', () => {
    const { create, answer } = supervisionTest();
    const { fixture, text, el } = create(MaterialsList);
    answer('SupervisionMaterialReports/GetAll', paged([materialFixture()]));
    fixture.detectChanges();
    expect(text()).toContain('بقيمة 325');
    expect(el.querySelector('a.number')!.getAttribute('href')).toBe('/supervision/materials/340');
  });
});
