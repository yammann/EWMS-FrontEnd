import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { dashboardSample, waitingSample } from '../../testing/monitoring-samples';
import { paged, supervisionTest } from '../../testing/supervision-testing';
import { WaitingList } from './waiting-list';

describe('WaitingList', () => {
  const LIST = 'SupervisionDashboards/Waiting';
  function open(options: Parameters<typeof supervisionTest>[0] = {}, rows = [waitingSample()]) {
    const t = supervisionTest(options);
    vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const view = t.create(WaitingList);
    const request = t.http.expectOne((r) => r.url.startsWith(`/api/${LIST}`));
    request.flush(paged(rows));
    t.answer('SupervisionDashboards/Contracting', dashboardSample());
    view.fixture.detectChanges();
    const href = () => view.el.querySelector('a.export')?.getAttribute('href');
    return { ...t, ...view, href, url: request.request.urlWithParams };
  }

  it('shows every waiting record, and exports the same', () => {
    const { url, text, href } = open();
    expect(url).toBe(`/api/${LIST}?page=1&pageSize=20`);
    expect(text()).toContain('TN-26-0004');
    expect(href()).toBe('/reports/supervision-stalled?all=1');
  });

  it('starts from the link, names its project, and hands its filters to the report', () => {
    const { url, http, fixture, text, href } = open({
      query: { tab: 'waiting', step: '14', project: '7', late: '1' },
    });
    expect(url).toBe(`/api/${LIST}?step=14&projectId=7&lateOnly=true&page=1&pageSize=20`);
    http.expectOne('/api/SupervisionProjects/Get/7').flush({ id: 7, code: 'P-7', name: 'مدرسة' });
    fixture.detectChanges();
    expect(text()).toContain('مدرسة');
    expect(text()).toContain('التوقيع (4)');
    // المتأخرة وحدها هي الأصل في التقرير
    expect(href()).toBe('/reports/supervision-stalled?project=7&step=14');
  });

  it('hides the project filter from someone who cannot read projects', () => {
    const { el, http, text } = open(
      { permissions: ['ViewSupervisionContractingDashboard'], query: { project: '7' } },
      [],
    );
    expect(el.querySelector('app-select[aria-label="المشروع"], app-select.project')).toBeNull();
    http.expectNone((r) => r.url.startsWith('/api/SupervisionProjects'));
    expect(text()).toContain('لا نتائج مطابقة');
    expect(el.querySelector('a.export')).toBeNull();
  });

  it('says that nothing waits, when nothing does', () => {
    expect(open({}, []).text()).toContain('لا معاملات تنتظر أحداً');
  });
});
