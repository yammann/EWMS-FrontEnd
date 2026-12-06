import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { EnvironmentInjector, createEnvironmentInjector, signal } from '@angular/core';
import { LIVE_QUIET_MS, changeConcerns, liveReload } from './live-reload';
import { ALL_TOPICS, NotificationService } from './notification.service';
import { UiActivityService } from './ui-activity.service';

describe('liveReload', () => {
  let service: NotificationService;
  const change = (topics: string[], keys: string[] | null = null) => service.dataChanged$.next({ topics, keys, origin: null });

  beforeEach(() => {
    vi.useFakeTimers();
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(NotificationService);
  });
  afterEach(() => vi.useRealTimers());

  it('reloads once for a burst of changes in its topics and ignores other topics', () => {
    const reload = vi.fn();
    TestBed.runInInjectionContext(() => liveReload(['studies', 'org'], reload));

    change(['maintenance']);
    vi.advanceTimersByTime(LIVE_QUIET_MS);
    expect(reload).not.toHaveBeenCalled();

    change(['studies']); change(['org']); change(['studies']);
    vi.advanceTimersByTime(LIVE_QUIET_MS);
    expect(reload).toHaveBeenCalledTimes(1);

    change([ALL_TOPICS]);                                 // بعد إعادة الاتصال: كل المجالات
    vi.advanceTimersByTime(LIVE_QUIET_MS);
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it('a details page reloads only for changes that concern its record', () => {
    const reload = vi.fn();
    const id = signal(13);
    TestBed.runInInjectionContext(() => liveReload('studies', reload, { keys: () => [`StudyProject:${id()}`] }));

    change(['studies'], ['StageTask:9', 'ProjectStage:5', 'StudyProject:20']);   // مهمة في مشروع آخر
    vi.advanceTimersByTime(LIVE_QUIET_MS);
    expect(reload).not.toHaveBeenCalled();

    change(['studies'], ['StageTask:4', 'ProjectStage:2', 'StudyProject:13']);   // مهمة في هذا المشروع
    vi.advanceTimersByTime(LIVE_QUIET_MS);
    expect(reload).toHaveBeenCalledTimes(1);

    change(['studies'], null);                                                  // دفعة بلا مفاتيح: لا يُعرف — يُحمَّل
    vi.advanceTimersByTime(LIVE_QUIET_MS);
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it('matches a bare type name against any record of that type', () => {
    const c = { topics: ['studies'], keys: ['StageTask:9', 'ProjectStage:5'], origin: null };
    expect(changeConcerns(c, ['studies'], ['StageTask'])).toBe(true);
    expect(changeConcerns(c, ['studies'], ['StudyRequest'])).toBe(false);
    expect(changeConcerns(c, ['studies'], [])).toBe(true);                     // السجل غير معروف بعد
    expect(changeConcerns(c, ['tasks'], ['StageTask'])).toBe(false);           // مجال آخر
  });

  it('waits while a dialog is open and reloads once after it closes', () => {
    const reload = vi.fn();
    const activity = TestBed.inject(UiActivityService);
    TestBed.runInInjectionContext(() => liveReload('tasks', reload));
    activity.modalOpened();

    change(['tasks']);
    vi.advanceTimersByTime(LIVE_QUIET_MS);
    TestBed.tick();
    expect(reload).not.toHaveBeenCalled();                // النموذج المفتوح لا تتغيّر بياناته تحته

    activity.modalClosed();
    TestBed.tick();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('holds the reload while pausedWhile is true', () => {
    const reload = vi.fn();
    const editing = signal(true);
    TestBed.runInInjectionContext(() => liveReload('todo', reload, { pausedWhile: () => editing() }));

    change(['todo']);
    vi.advanceTimersByTime(LIVE_QUIET_MS);
    TestBed.tick();
    expect(reload).not.toHaveBeenCalled();

    editing.set(false);
    TestBed.tick();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('watches its topics on the server while the page is open', () => {
    const unwatch = vi.fn();
    const watch = vi.spyOn(service, 'watch').mockReturnValue(unwatch);
    const page = createEnvironmentInjector([], TestBed.inject(EnvironmentInjector));
    page.runInContext(() => liveReload(['studies', 'org'], () => undefined));
    expect(watch).toHaveBeenCalledWith(['studies', 'org']);
    expect(unwatch).not.toHaveBeenCalled();

    page.destroy();                                       // إغلاق الصفحة يلغي اشتراكها لدى الخادم
    expect(unwatch).toHaveBeenCalledTimes(1);
  });
});
