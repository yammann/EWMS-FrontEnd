import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { indicatorSample, indicatorsSample } from '../../testing/monitoring-samples';
import { supervisionTest } from '../../testing/supervision-testing';
import { IndicatorsPanel } from './indicators-panel';

describe('IndicatorsPanel', () => {
  const URL = 'SupervisionDashboards/Indicators';
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 29, 10));
  });
  afterEach(() => vi.useRealTimers());

  function open(options: Parameters<typeof supervisionTest>[0] = {}, data = indicatorsSample()) {
    const t = supervisionTest(options);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const view = t.create(IndicatorsPanel);
    /** يجيب طلب المؤشرات المعلّق ويعيد معاملاته */
    const load = (answer = data) => {
      const request = t.http.expectOne((r) => r.url.startsWith(`/api/${URL}`));
      request.flush(answer);
      view.fixture.detectChanges();
      return decodeURIComponent(request.request.urlWithParams.split('?')[1]);
    };
    const first = load();
    const cells = () =>
      [...view.el.querySelectorAll('tbody tr:not(.details)')].map((row) =>
        [...row.querySelectorAll('td')].map((c) => c.textContent?.trim()),
      );
    const href = () => view.el.querySelector('a.export')?.getAttribute('href');
    return { ...t, ...view, navigate, load, first, cells, href };
  }

  it('starts with this month, and says that it is not over yet', () => {
    const { first, text, button, href } = open();
    expect(first).toBe('from=2026-12-01&to=2026-12-31');
    expect(text()).toContain('مقارنةً بما بين 2026/11/01 و2026/11/30');
    expect(text()).toContain('لم تنتهِ الفترة بعد (بقي يومان)');
    expect(button('هذا الشهر')?.getAttribute('aria-pressed')).toBe('true');
    expect(href()).toBe('/reports/supervision-indicators?from=2026-12-01&to=2026-12-31');
    // قسم بلا مؤشرات لا يظهر
    expect(text()).not.toContain('الأداء');
  });

  it('changes the period from its buttons and dates, always sending both ends', () => {
    const { c, button, fixture, load, navigate, text } = open();
    button('الشهر الماضي')!.click();
    fixture.detectChanges();
    expect(load()).toBe('from=2026-11-01&to=2026-11-30');
    expect(text()).not.toContain('لم تنتهِ الفترة بعد');
    expect(navigate.mock.lastCall?.[1]?.queryParams).toMatchObject({
      from: '2026-11-01',
      to: '2026-11-30',
    });
    c.setFrom('2026-10-15');
    fixture.detectChanges();
    expect(load()).toBe('from=2026-10-15&to=2026-11-30');
    expect(c.period()).toBe('');
    // حقل مُسح لا يُرسل فترة ناقصة
    c.setTo('');
    fixture.detectChanges();
    button('هذا الشهر')!.click();
    fixture.detectChanges();
    expect(load()).toBe('from=2026-12-01&to=2026-12-31');
    // الشهر الحالي هو الأصل، فلا يُكتب في الرابط
    expect([c.from(), c.to()]).toEqual(['', '']);
  });

  it('starts from the filters of the link, and hands them to the report', () => {
    const { first, href } = open({
      query: {
        from: '2026-10-01',
        to: '2026-12-31',
        path: '2',
        party: 'مديرية التربية',
        contractor: '8',
      },
    });
    expect(first).toBe(
      'from=2026-10-01&to=2026-12-31&path=2&contractorId=8&requestingParty=مديرية+التربية',
    );
    expect(decodeURIComponent(href()!)).toBe(
      '/reports/supervision-indicators?from=2026-10-01&to=2026-12-31&path=2&party=مديرية التربية&contractor=8',
    );
  });

  it('writes a missing comparison as a dash, a number of now as such, and each currency alone', () => {
    const amount = { key: 'signedValue', label: 'قيمة العقود', unit: 'amount', items: [] } as const;
    const { cells } = open(
      {},
      indicatorsSample([
        indicatorSample({ previous: 0, changePercent: null, items: [] }),
        indicatorSample({ key: 'held', isSnapshot: true, previous: null, items: [] }),
        indicatorSample({ ...amount, items: [], currency: 1, value: 900, higherIsBetter: true }),
        indicatorSample({ ...amount, items: [], currency: 2, value: 70, changePercent: -5 }),
        indicatorSample({ key: 'days', unit: 'days', value: null, changePercent: null, items: [] }),
      ]),
    );
    expect(cells()).toEqual([
      ['عمليات أُعلن عنها', '8', '0', '—'],
      ['عمليات أُعلن عنها', '8', 'الآن، لا يتبع الفترة'],
      ['قيمة العقود', '900 $', '5 $', 'زاد 60%'],
      ['قيمة العقود', '70 ل.س', '5 ل.س', 'نقص 5%'],
      ['عمليات أُعلن عنها', '—', '5 أيام', '—'],
    ]);
  });

  it('opens the breakdown of one indicator, and keeps it open when the period changes', () => {
    const rate = indicatorSample({
      key: 'returnedRate',
      label: 'وثائق أُعيدت',
      unit: 'percent',
      value: 25,
      items: [
        { label: 'أُرسلت', value: 8, previous: 4 },
        { label: 'أُعيدت', value: 2, previous: 0 },
      ],
    });
    const { button, fixture, el, load } = open({}, indicatorsSample([indicatorSample(), rate]));
    button('وثائق أُعيدت')!.click();
    fixture.detectChanges();
    const bars = () =>
      [...el.querySelectorAll('app-indicator-bars li')].map((b) => b.textContent?.trim());
    // طرفا النسبة عددان، لا نسبتان
    expect(bars()).toEqual(['أُرسلت8السابقة: 4', 'أُعيدت2السابقة: 0']);
    expect(
      el.querySelector<HTMLElement>('app-indicator-bars li:last-child .fill')?.style.width,
    ).toBe('25%');
    button('هذه السنة')!.click();
    fixture.detectChanges();
    load();
    expect(bars()).toHaveLength(2);
    button('وثائق أُعيدت')!.click();
    fixture.detectChanges();
    expect(bars()).toHaveLength(0);
  });
});
