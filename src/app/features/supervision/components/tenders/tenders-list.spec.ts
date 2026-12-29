import { Router } from '@angular/router';
import { TestBed } from '@angular/core/testing';
import { supervisionTest } from '../../testing/supervision-testing';
import { TendersList } from './tenders-list';

describe('TendersList', () => {
  const LIST = '/api/SupervisionTenders/GetAll';
  function open(query: Record<string, string>, inputs: Record<string, unknown> = {}) {
    const t = supervisionTest({ query });
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const view = t.create(TendersList, inputs);
    // طلب واحد: أول تحميل بفلاتر الرابط، لا تحميل كامل يتبعه آخر
    const { request } = t.http.expectOne((r) => r.url.startsWith(LIST));
    return { ...t, ...view, navigate, url: request.urlWithParams };
  }

  it('starts from the filters of the link that led to it', () => {
    const { url, c, navigate } = open({ status: '3', branch: '6', active: '1', path: 'x' });
    expect(url).toBe(`${LIST}?status=3&branchId=6&active=true&page=1&pageSize=20`);
    expect(c.path()).toBe(0);
    // المعامل غير الصالح يُزال من الرابط
    expect(navigate).toHaveBeenCalledOnce();
  });

  it('keeps the link in step with the filters, and clears both', () => {
    const { c, fixture, navigate } = open({ status: '3' });
    expect(navigate).not.toHaveBeenCalled();
    c.search.set('كهرباء');
    fixture.detectChanges();
    const link = { q: 'كهرباء', status: '3', path: null, branch: null, active: null };
    expect(navigate).toHaveBeenLastCalledWith([], {
      queryParams: link,
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
    c.clear();
    fixture.detectChanges();
    expect(c.hasFilter()).toBe(false);
    expect(navigate.mock.lastCall?.[1]?.queryParams).toEqual({ ...link, q: null, status: null });
  });

  it('leaves the link of a project page alone', () => {
    const { url, c, fixture, navigate } = open({ status: '3' }, { projectId: 7 });
    expect(url).toBe(`${LIST}?projectId=7&page=1&pageSize=20`);
    c.status.set(4);
    fixture.detectChanges();
    expect(navigate).not.toHaveBeenCalled();
  });
});
