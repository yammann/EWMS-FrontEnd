import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TickerItem, WorkdayCompanion } from '../data-access/workday-companion.service';
import { WorkdayTicker } from './workday-ticker';

/** عبارة الإقامة كما تبنيها الخدمة: كائن جديد كل ثانية بالمفتاح نفسه */
const iqama = (): TickerItem => ({
  key: 'prayer-dhuhr-iqama-wait',
  kind: 'iqama-wait',
  icon: 'hourglass',
  title: 'إقامة صلاة الظهر',
  text: 'الدعاء بين الأذان والإقامة لا يُردّ.',
  target: 770,
  from: 755,
});

describe('WorkdayTicker — انزلاق العبارة الطويلة', () => {
  const current = signal<TickerItem | null>(null);
  const minutes = signal(760);
  let available = 0;
  let resized: () => void = () => {};
  let disconnected = 0;

  beforeEach(() => {
    vi.useFakeTimers();
    current.set(iqama());
    minutes.set(760);
    available = 200;
    disconnected = 0;
    vi.spyOn(Element.prototype, 'scrollWidth', 'get').mockReturnValue(300);
    vi.spyOn(Element.prototype, 'clientWidth', 'get').mockImplementation(() => available);
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: () => void) {
          resized = callback;
        }
        observe() {}
        disconnect() {
          disconnected++;
        }
      },
    );
    TestBed.configureTestingModule({
      providers: [
        {
          provide: WorkdayCompanion,
          useValue: {
            current,
            minutes,
            position: signal(null),
            myDay: signal(null),
            prefs: signal({ muted: [], prayers: true, sound: false }),
            orgNow: signal(new Date()),
            start: () => {},
            setPaused: () => {},
          },
        },
      ],
    });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  function setup() {
    const f = TestBed.createComponent(WorkdayTicker);
    const el: HTMLElement = f.nativeElement;
    const settle = (ms: number) => {
      f.detectChanges();
      vi.advanceTimersByTime(ms);
      f.detectChanges();
    };
    settle(1000);
    return { f, settle, sliding: () => !!el.querySelector('.text-box.marquee') };
  }

  it('keeps sliding while the countdown ticks every second', () => {
    const { settle, sliding } = setup();
    expect(sliding()).toBe(true);
    for (let s = 1; s <= 3; s++) {
      minutes.set(760 + s / 60);
      current.set(iqama());
      settle(0);
      expect(sliding()).toBe(true);
    }
  });

  it('measures again when the available width changes', () => {
    const { settle, sliding } = setup();
    available = 400;
    resized();
    settle(0);
    expect(sliding()).toBe(false);
    available = 200;
    resized();
    settle(0);
    expect(sliding()).toBe(true);
  });

  it('starts over for a new phrase and stops watching the old one', () => {
    const { settle, sliding } = setup();
    current.set({ ...iqama(), key: 'prayer-dhuhr-iqama', kind: 'iqama' });
    settle(0);
    expect(sliding()).toBe(false);
    expect(disconnected).toBe(1);
    settle(1000);
    expect(sliding()).toBe(true);
  });
});
