import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { LIVE_QUIET_MS } from '@core/services/live-reload';
import { NotificationService } from '@core/services/notification.service';
import { dashboardSample, deadlineSample } from '../../testing/monitoring-samples';
import { supervisionTest } from '../../testing/supervision-testing';
import { ContractingDashboard } from './contracting-dashboard';

describe('ContractingDashboard', () => {
  const URL = 'SupervisionDashboards/Contracting';
  function open(options: Parameters<typeof supervisionTest>[0] = {}, data = dashboardSample()) {
    const t = supervisionTest(options);
    vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const view = t.create(ContractingDashboard);
    const request = t.http.expectOne((r) => r.url.startsWith(`/api/${URL}`));
    request.flush(data);
    view.fixture.detectChanges();
    const links = () => [...view.el.querySelectorAll('a')].map((a) => a.getAttribute('href'));
    return { ...t, ...view, links, url: request.request.urlWithParams };
  }

  it('asks for the period and branch of the link', () => {
    const { url } = open({ query: { days: '60', branch: '6' } });
    expect(url).toBe(`/api/${URL}?branchId=6&days=60`);
  });

  it('shows every count, and leads each stage to its list with the chosen branch', () => {
    const { text, links, el } = open({ query: { branch: '6' } });
    const tiles = [...el.querySelectorAll('.stat-value')].map((v) => v.textContent);
    expect(tiles).toEqual(['5', '2', '1', '0']);
    expect(text()).toContain('من 6 تنتظر خطوة');
    expect(links()).toContain('/supervision/tenders?status=3&branch=6');
    expect(links()).toContain('/supervision/contracts?status=1&branch=6');
    // خطوة فارغة: ظاهرة بلا رابط
    expect(text()).toContain('0معتمد');
    expect(links()).not.toContain('/supervision/tenders?status=2&branch=6');
    expect(links()).toContain('/supervision/contracts?tab=guarantees&status=1&kind=2&branch=6');
    expect(links()).toContain('/reports/supervision-stalled?branch=6');
  });

  it('leads to the rest of the late ones when the table does not hold them all', () => {
    expect(open().links()).toContain('/?tab=waiting');
    TestBed.resetTestingModule();
    const { links } = open({ query: { branch: '6' } }, dashboardSample({ lateTotal: 14 }));
    expect(links()).toContain('/?tab=waiting&late=1&branch=6');
  });

  it('marks lateness and missed dates only when there are any', () => {
    const calm = open({}, dashboardSample({ lateTotal: 0, stalled: [], deadlines: [] }));
    expect(calm.el.querySelector('.stat-alert')).toBeNull();
    expect(calm.text()).toContain('لا معاملات متأخرة');
    expect(calm.text()).toContain('لا مواعيد فائتة ولا قادمة');
    TestBed.resetTestingModule();
    const { el } = open({}, dashboardSample({ overdueDeadlines: 2 }));
    expect(el.querySelectorAll('.stat-alert')).toHaveLength(2);
  });

  it('reads a missed closing hour from the flag, not from the number of days', () => {
    const { text, el } = open(
      {},
      dashboardSample({
        deadlines: [
          deadlineSample({ kind: 1, entityId: 1, daysLeft: 0, isOverdue: true }),
          deadlineSample({ entityId: 2, daysLeft: -2, isOverdue: true }),
          deadlineSample({ entityId: 3, daysLeft: 0 }),
          deadlineSample({ entityId: 4, daysLeft: 2 }),
        ],
        deadlinesTotal: 73,
        stalled: [],
        guarantees: [],
      }),
    );
    const due = [...el.querySelectorAll('td.nowrap > span:first-child')].map((d) => d.textContent);
    expect(due).toEqual(['فات اليوم', 'فات منذ يومين', 'اليوم', 'بعد يومين']);
    expect(text()).toContain('تُعرض أول 4');
  });

  it('names a guarantee once, and opens it over its list', () => {
    const title = 'تأمين أولي (كفالة مصرفية رقم ك-9031) — مازن صقر';
    const { text, links } = open(
      {},
      dashboardSample({
        stalled: [],
        deadlines: [
          deadlineSample({ kind: 6, entityType: 4, entityId: 9, number: 'ك-9031', title }),
        ],
      }),
    );
    expect(text().split('ك-9031')).toHaveLength(2);
    expect(links()).toContain('/supervision/contracts?tab=guarantees&guarantee=9');
  });

  it('shows names without links to someone who holds the dashboard alone', () => {
    const { links, text } = open({ permissions: ['ViewSupervisionContractingDashboard'] });
    // «كل المنتظر» في الصفحة نفسها، وبصلاحيتها
    expect(links()).toEqual(['/?tab=waiting']);
    expect(text()).toContain('TN-26-0004');
    expect(text()).toContain('TS-26-0003');
  });

  it('refreshes on any save in supervision, keeping what is on screen', () => {
    vi.useFakeTimers();
    try {
      const { answer, fixture, text } = open();
      TestBed.inject(NotificationService).dataChanged$.next({
        topics: ['supervision'],
        keys: null,
        origin: null,
      });
      vi.advanceTimersByTime(LIVE_QUIET_MS);
      fixture.detectChanges();
      expect(text()).toContain('أين تقف المعاملات');
      expect(answer(URL, dashboardSample({ waitingTotal: 9 }))).toBe(1);
      fixture.detectChanges();
      expect(text()).toContain('من 9 تنتظر خطوة');
    } finally {
      vi.useRealTimers();
    }
  });
});
