import { TestBed } from '@angular/core/testing';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { apiErrorInterceptor } from '@core/interceptors/api-error.interceptor';
import { StudyDashboard, StudyStageCounts } from '../../data-access/studies.models';
import { millions, niceStep } from '../../utils/chart-scale';
import { StudyDashboardPage } from './study-dashboard-page';

const counts = (c: Partial<StudyStageCounts> = {}): StudyStageCounts => ({
  awaitingAssignment: 0,
  assigned: 0,
  startOrdered: 0,
  responded: 0,
  cancelled: 0,
  delivered: 0,
  ...c,
});

const sample: StudyDashboard = {
  branchName: 'فرع الدراسات',
  total: 10,
  generatedAt: '2026-12-06T10:00:00Z',
  counts: counts({ awaitingAssignment: 4, assigned: 3, delivered: 3 }),
  byStudyBranch: [
    {
      studyBranchId: 2,
      name: 'الشرقية',
      code: 5,
      total: 3,
      counts: counts({ awaitingAssignment: 2, assigned: 1 }),
      estimatedCostSyp: 2_000_000,
      unconvertedCostCount: 0,
    },
    {
      studyBranchId: 1,
      name: 'المركزية',
      code: 0,
      total: 7,
      counts: counts({ awaitingAssignment: 2, assigned: 2, delivered: 3 }),
      estimatedCostSyp: 182_000_000,
      unconvertedCostCount: 1,
    },
  ],
};

describe('Study dashboard page', () => {
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([apiErrorInterceptor])),
        provideHttpClientTesting(),
        provideRouter([]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  async function render(data: StudyDashboard = sample) {
    const fixture = TestBed.createComponent(StudyDashboardPage);
    http.expectOne((r) => r.method === 'GET' && r.url === '/api/Dashboard/Studies').flush(data);
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('shows the seven gauges with the approved titles, cancellation first and the total last', async () => {
    const el = await render();
    const titles = [...el.querySelectorAll('app-study-gauge .g-label')].map((e) =>
      e.textContent?.trim(),
    );
    expect(titles).toEqual([
      'الدراسات التي صدر بها أمر إلغاء',
      'الدراسات التي صدر بها أمر بدء',
      'الدراسات التي تم الرد على تكليفها',
      'عدد الدراسات التي صدر بها تكليف',
      'الدراسات بانتظار إصدار تكليف',
      'عدد المشاريع التي تم تسليمها',
      'عدد المشاريع الإجمالي',
    ]);
    expect([...el.querySelectorAll('.g-value')].map((e) => e.textContent)).toEqual([
      '0',
      '0',
      '0',
      '3',
      '4',
      '3',
      '10',
    ]);
  });

  it('draws the three charts with their approved titles', async () => {
    const el = await render();
    // حالة التكاليف والمسلّمة في صف، والكشوف التقديرية في صف وحدها تحتهما
    expect([...el.querySelectorAll('.charts .chart-panel h2')].map((e) => e.textContent)).toEqual([
      'حالة التكاليف وفق الأفرع الجغرافية',
      'المشاريع التي تم تسليمها حسب الأفرع الجغرافية',
    ]);
    expect(el.querySelector('.charts + .chart-panel h2')?.textContent).toBe(
      'توزع قيمة الكشوف التقديرية للدراسات المنتهية وفق الأفرع الجغرافية',
    );
    // الأعمدة من الأكبر: المركزية أولاً، وقطعة لكل مرحلة غير صفرية (3 + 2)
    expect([...el.querySelectorAll('.xlabels span')].map((e) => e.textContent)).toEqual([
      'المركزية',
      'الشرقية',
    ]);
    expect(el.querySelectorAll('.seg').length).toBe(5);
    expect(el.querySelector('.seg')?.getAttribute('title')).toBe(
      'المركزية — بانتظار إصدار التكليف: 2',
    );
    expect([...el.querySelectorAll('.col-total')].map((e) => e.textContent)).toEqual(['7', '3']);
    // الدائري: فرع واحد فيه مشاريع مسلّمة = 100%
    expect(el.querySelectorAll('app-study-pie path').length).toBe(1);
    expect(el.querySelector('app-study-pie text')?.textContent).toBe('المركزية 100%');
    // الكلفة بالملايين، والأكبر أولاً
    expect([...el.querySelectorAll('app-study-cost-bars .val')].map((e) => e.textContent)).toEqual([
      '182M',
      '2M',
    ]);
    expect(el.textContent).toContain('1 رد بالدولار بلا سعر صرف');
  });

  it('fades the other stages while the pointer is on a legend entry', async () => {
    const el = await render();
    el.querySelectorAll('.legend li')[0].dispatchEvent(new Event('mouseenter'));
    TestBed.tick();
    expect(el.querySelectorAll('.seg.faded').length).toBe(3);
  });

  it('shows empty charts when the branch has no studies', async () => {
    const el = await render({ ...sample, total: 0, counts: counts(), byStudyBranch: [] });
    expect(el.textContent).toContain('لا توجد دراسات مسجّلة');
    expect(el.textContent).toContain('لم تُسلَّم مشاريع بعد');
  });

  it('picks readable axis steps and formats millions', () => {
    expect(niceStep(153, 4)).toBe(50);
    expect(niceStep(182_000_000, 4)).toBe(50_000_000);
    expect(millions(1_600_000)).toBe('2M');
  });
});
