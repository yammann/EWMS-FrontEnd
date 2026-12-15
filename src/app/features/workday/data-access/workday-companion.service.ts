import {
  DestroyRef,
  Injectable,
  computed,
  effect,
  inject,
  linkedSignal,
  signal,
  untracked,
} from '@angular/core';
import { forkJoin } from 'rxjs';
import { AuthService } from '@core/services/auth.service';
import { IconName } from '@shared/ui/icon';
import {
  CATEGORY_ICONS,
  MessageCategory,
  MyDay,
  PrayerCalcMethod,
  TodayMessage,
  WorkdayPeriod,
  WorkdaySettings,
  timeToMinutes,
} from './workday.models';
import { WorkdayService } from './workday.service';
import { PRAYERS, PrayerDay, PrayerKey, computePrayerDay } from '../utils/prayer-times';
import {
  PrayerPhase,
  currentPeriod,
  nextPrayer,
  prayerPhase,
  seededShuffle,
} from '../utils/workday-timeline';
import { readJson, writeJson } from '@core/utils/storage';

/** نوع العنصر المعروض في الشريط: يحدد الأيقونة واللون وحركة الظهور */
export type TickerKind =
  | 'greeting'
  | 'dhikr'
  | 'hadith'
  | 'tip'
  | 'motivation'
  | 'health'
  | 'farewell'
  | 'summary'
  | 'holiday'
  | 'welcome-back'
  | 'announce'
  | 'prayer-soon'
  | 'adhan'
  | 'iqama-wait'
  | 'iqama';

export interface TickerItem {
  /** مفتاح ثابت للعنصر: تغيّره = حركة دخول جديدة */
  key: string;
  kind: TickerKind;
  icon: IconName;
  title: string;
  text: string;
  source?: string | null;
  /** للعدّادات: الوقت المستهدف وبداية المرحلة (دقائق بتوقيت المؤسسة) */
  target?: number;
  from?: number;
}

export interface WorkdayPrefs {
  /** التصنيفات التي كتمها المستخدم */
  muted: MessageCategory[];
  /** تنبيهات الصلاة في الشريط */
  prayers: boolean;
  /** نغمة هادئة عند اقتراب الأذان والأذان والإقامة */
  sound: boolean;
}

const PREFS_KEY = 'ewms_workday';
const DEFAULT_PREFS: WorkdayPrefs = { muted: [], prayers: true, sound: false };
/** مدة بقاء الرسالة قبل التالية */
export const ROTATE_MS = 40_000;
/** مدة العنصر المؤقت (ترحيب الدخول، المعاينة، التذكير الصحي) */
const OVERRIDE_MS = 25_000;
/** تحديث «يومي» (ملخص المهام) */
const MY_DAY_REFRESH_MS = 20 * 60_000;
/** الإفطار: يظهر عدّاده في الساعات الثلاث الأخيرة قبل المغرب */
const IFTAR_WINDOW = 180;

const CATEGORY_KIND: Record<MessageCategory, TickerKind> = {
  [MessageCategory.Greeting]: 'greeting',
  [MessageCategory.Dhikr]: 'dhikr',
  [MessageCategory.Hadith]: 'hadith',
  [MessageCategory.WorkTip]: 'tip',
  [MessageCategory.Motivation]: 'motivation',
  [MessageCategory.Health]: 'health',
  [MessageCategory.Farewell]: 'farewell',
};

const PRAYER_LABEL: Record<PrayerKey, string> = {
  fajr: 'الفجر',
  sunrise: 'الشروق',
  dhuhr: 'الظهر',
  asr: 'العصر',
  maghrib: 'المغرب',
  isha: 'العشاء',
};

function loadPrefs(): WorkdayPrefs {
  const v = readJson(PREFS_KEY) as { muted?: unknown; prayers?: unknown; sound?: unknown } | null;
  if (!v || typeof v !== 'object') return { ...DEFAULT_PREFS };
  return {
    muted: Array.isArray(v.muted) ? v.muted.filter((n: unknown) => typeof n === 'number') : [],
    prayers: v.prayers !== false,
    sound: v.sound === true,
  };
}

/**
 * «رفيق الدوام» (2026-12-06): يقرأ الإعدادات ورسائل اليوم و«يومي» مرة، ثم يحسب كل ثانية ما يُعرض في وسط الشريط العلوي:
 * مرحلة الصلاة إن كنا في نافذتها، وإلا عنصر مؤقت (ترحيب الدخول/تذكير صحي/معاينة)، وإلا رسائل الفترة بالتناوب.
 * الوقت كله بتوقيت المؤسسة (utcOffsetMinutes)، لا بتوقيت جهاز المستخدم.
 */
@Injectable({ providedIn: 'root' })
export class WorkdayCompanion {
  private api = inject(WorkdayService);
  private auth = inject(AuthService);

  readonly settings = signal<WorkdaySettings | null>(null);
  readonly myDay = signal<MyDay | null>(null);
  readonly messages = signal<TodayMessage[]>([]);
  readonly prefs = signal<WorkdayPrefs>(loadPrefs());
  /** المستخدم يمرّر المؤشر فوق الشريط: يتوقف التناوب */
  readonly paused = signal(false);

  /** الساعة بتوقيت المؤسسة: Date بحقول UTC تساوي الوقت المحلي للمؤسسة */
  private readonly clock = signal(Date.now());
  private readonly offset = computed(() => this.settings()?.utcOffsetMinutes ?? 180);
  readonly orgNow = computed(() => new Date(this.clock() + this.offset() * 60_000));
  /** الدقائق منذ منتصف الليل (بكسر الثواني) */
  readonly minutes = computed(() => {
    const d = this.orgNow();
    return d.getUTCHours() * 60 + d.getUTCMinutes() + d.getUTCSeconds() / 60;
  });
  readonly dateKey = computed(() => this.orgNow().toISOString().slice(0, 10));
  private readonly dayOfWeek = computed(() => this.orgNow().getUTCDay());

  readonly isRamadan = computed(() => this.myDay()?.isRamadan ?? false);

  /** دوام اليوم (دوام رمضان إن كان اليوم من رمضان وأُدخلت أوقاته) */
  readonly workHours = computed(() => {
    const s = this.settings();
    if (!s) return null;
    const ramadan = this.isRamadan() && s.ramadanEnabled;
    const start =
      (ramadan ? timeToMinutes(s.ramadanWorkStart) : null) ?? timeToMinutes(s.workStart) ?? 480;
    const end =
      (ramadan ? timeToMinutes(s.ramadanWorkEnd) : null) ?? timeToMinutes(s.workEnd) ?? 930;
    return { start, end };
  });

  /** مواقيت اليوم بعد التعديل اليدوي */
  readonly prayerTimes = computed<PrayerDay | null>(() => this.timesFor(this.dateKey()));

  readonly iqamaMinutes = computed<Record<string, number>>(() => {
    const s = this.settings();
    if (!s) return {} as Record<string, number>;
    return {
      fajr: s.fajrIqamaMinutes,
      dhuhr: s.dhuhrIqamaMinutes,
      asr: s.asrIqamaMinutes,
      maghrib: s.maghribIqamaMinutes,
      isha: s.ishaIqamaMinutes,
    };
  });

  readonly period = computed<WorkdayPeriod | null>(() => {
    const work = this.workHours();
    const times = this.prayerTimes();
    const day = this.myDay();
    if (!work || !times || !day) return null;
    return currentPeriod({
      now: this.minutes(),
      workStart: work.start,
      workEnd: work.end,
      dhuhr: times.dhuhr,
      isWorkDay: day.isWorkDay,
      isHoliday: !!day.holiday,
      isFriday: this.dayOfWeek() === 5,
    });
  });

  readonly prayersOn = computed(
    () => this.prefs().prayers && !!this.settings()?.prayerRemindersEnabled,
  );

  readonly phase = computed<PrayerPhase | null>(() => {
    const times = this.prayerTimes();
    const s = this.settings();
    if (!times || !s || !this.prayersOn()) return null;
    return prayerPhase(this.minutes(), times, this.iqamaMinutes(), s.prayerReminderMinutes);
  });

  /** الشارة الجانبية: الإفطار في رمضان، وإلا الصلاة القادمة (فجر الغد بعد العشاء) */
  readonly nextChip = computed(() => {
    const times = this.prayerTimes();
    if (!times) return null;
    const now = this.minutes();
    if (this.isRamadan() && now < times.maghrib && now >= times.maghrib - IFTAR_WINDOW) {
      return {
        kind: 'iftar' as const,
        label: 'الإفطار',
        at: times.maghrib,
        remaining: times.maghrib - now,
        tomorrow: false,
      };
    }
    const next = nextPrayer(now, times);
    if (next)
      return {
        kind: 'prayer' as const,
        label: PRAYER_LABEL[next.prayer],
        at: next.at,
        remaining: next.at - now,
        tomorrow: false,
      };
    const tomorrow = this.timesFor(this.shiftDate(this.dateKey(), 1));
    if (!tomorrow) return null;
    return {
      kind: 'prayer' as const,
      label: PRAYER_LABEL.fajr,
      at: tomorrow.fajr,
      remaining: tomorrow.fajr + 1440 - now,
      tomorrow: true,
    };
  });

  /* ---------------- التناوب ---------------- */

  /** موضع التناوب؛ تغيّر الفترة يعيده لأول عناصرها */
  private readonly slot = linkedSignal({ source: this.period, computation: () => 0 });
  private readonly override = signal<{ item: TickerItem; until: number } | null>(null);
  private readonly firstName = computed(
    () => (this.auth.currentUser()?.fullName ?? '').trim().split(/\s+/)[0] ?? '',
  );

  /** عناصر الفترة الحالية بترتيب ثابت لليوم: الخاصة أولاً (العودة من الإجازة، العطلة، ملخص اليوم) ثم الرسائل */
  readonly pool = computed<TickerItem[]>(() => {
    const period = this.period();
    const day = this.myDay();
    const s = this.settings();
    if (period == null || !day || !s) return [];
    const muted = new Set(this.prefs().muted);
    const items: TickerItem[] = [];
    const name = this.firstName();

    const back = day.returnedFromVacation;
    if (
      back &&
      [WorkdayPeriod.BeforeWork, WorkdayPeriod.WorkStart, WorkdayPeriod.Morning].includes(period)
    ) {
      items.push({
        key: 'welcome-back',
        kind: 'welcome-back',
        icon: 'airplane',
        title: `أهلاً بعودتك${name ? ' يا ' + name : ''}`,
        text: `انتهت ${back.vacationType} (${back.days} ${back.days > 2 && back.days < 11 ? 'أيام' : 'يوم'} عمل). نتمنى أن تكون قد استمتعت بها، وسعداء بعودتك.`,
      });
    }
    if (day.holiday && period === WorkdayPeriod.Holiday) {
      items.push({
        key: 'holiday-today',
        kind: 'holiday',
        icon: 'beach',
        title: `عطلة: ${day.holiday.name}`,
        text: 'اليوم عطلة رسمية، نتمنى لك وقتاً طيباً مع عائلتك.',
      });
    }
    const endish = [WorkdayPeriod.BeforeEnd, WorkdayPeriod.WorkEnd].includes(period);
    if (
      day.nextHoliday &&
      day.nextHoliday.daysLeft <= 3 &&
      (endish || period === WorkdayPeriod.Midday)
    ) {
      const n = day.nextHoliday.daysLeft;
      items.push({
        key: 'holiday-next',
        kind: 'holiday',
        icon: 'beach',
        title: `اقتربت عطلة ${day.nextHoliday.name}`,
        text:
          n <= 1
            ? 'تبدأ العطلة غداً، رتّب مهامك قبل المغادرة.'
            : `تبدأ العطلة بعد ${n} أيام، خطّط لإنهاء أعمالك قبلها.`,
      });
    }
    if (endish && s.endOfDaySummaryEnabled) {
      const summary = this.summaryText(day);
      if (summary)
        items.push({
          key: 'summary',
          kind: 'summary',
          icon: 'checklist',
          title: 'ملخص يومك',
          text: summary,
        });
    }

    const msgs = this.messages().filter((m) => m.period === period && !muted.has(m.category));
    const shuffled = seededShuffle(msgs, `${this.dateKey()}-${period}`);
    // الترحيب أولاً في كل فترة، ثم البقية بالخلط الثابت
    shuffled.sort(
      (a, b) =>
        Number(b.category === MessageCategory.Greeting) -
        Number(a.category === MessageCategory.Greeting),
    );
    for (const m of shuffled) items.push(this.fromMessage(m));

    if (!items.length) items.push(this.fallback(period));
    return items;
  });

  readonly current = computed<TickerItem | null>(() => {
    const phase = this.phase();
    if (phase) return this.fromPhase(phase);
    const o = this.override();
    if (o && o.until > this.clock()) return o.item;
    const pool = this.pool();
    return pool.length ? pool[this.slot() % pool.length] : null;
  });

  readonly position = computed(() => {
    const pool = this.pool();
    const o = this.override();
    return pool.length > 1 && !this.phase() && !(o && o.until > this.clock())
      ? { index: (this.slot() % pool.length) + 1, total: pool.length }
      : null;
  });

  private started = false;
  private rotateTimer: ReturnType<typeof setTimeout> | undefined;
  private destroyRef = inject(DestroyRef);

  constructor() {
    // اليوم تغيّر (منتصف الليل): رسائل اليوم الجديد و«يومي» من جديد
    effect(() => {
      this.dateKey();
      untracked(() => {
        if (this.started) this.load();
      });
    });
    // تذكير صحي كل N دقيقة أثناء الدوام
    effect(() => {
      const s = this.settings();
      const work = this.workHours();
      const period = this.period();
      if (
        !s?.healthRemindersEnabled ||
        !work ||
        this.prefs().muted.includes(MessageCategory.Health)
      )
        return;
      if (
        period == null ||
        ![WorkdayPeriod.WorkStart, WorkdayPeriod.Morning, WorkdayPeriod.Midday].includes(period)
      )
        return;
      const every = Math.max(30, s.healthReminderEveryMinutes);
      const round = Math.floor((this.minutes() - work.start) / every);
      if (round < 1) return;
      untracked(() => this.healthReminder(round));
    });
    // نغمة عند تغيّر مرحلة الصلاة
    let lastPhase = '';
    effect(() => {
      const p = this.phase();
      const key = p ? `${p.prayer}-${p.kind}` : '';
      if (
        key &&
        key !== lastPhase &&
        p!.kind !== 'iqama-wait' &&
        untracked(() => this.prefs().sound) &&
        lastPhase !== ''
      )
        chime(p!.kind);
      lastPhase = key || 'none';
    });
    effect(() => writeJson(PREFS_KEY, this.prefs()));
    this.destroyRef.onDestroy(() => clearTimeout(this.rotateTimer));
  }

  /** يبدأ مرة واحدة (من الشريط العلوي): التحميل والساعة والتناوب */
  start() {
    if (this.started) return;
    this.started = true;
    this.load();
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      this.clock.set(Date.now());
      timer = setTimeout(tick, 1000 - (Date.now() % 1000));
    };
    timer = setTimeout(tick, 1000 - (Date.now() % 1000));
    const refresh = setInterval(
      () => this.api.myDay().subscribe({ next: (d) => this.myDay.set(d), error: () => {} }),
      MY_DAY_REFRESH_MS,
    );
    this.destroyRef.onDestroy(() => {
      clearTimeout(timer);
      clearInterval(refresh);
    });
    this.scheduleRotation();
  }

  private load() {
    forkJoin({
      settings: this.api.settings(),
      myDay: this.api.myDay(),
      messages: this.api.todayMessages(),
    }).subscribe({
      next: (r) => {
        this.settings.set(r.settings);
        this.myDay.set(r.myDay);
        this.messages.set(r.messages);
      },
      error: () => {}, // الشريط يبقى هادئاً: لا نزعج المستخدم بخطأ في ميزة ثانوية
    });
  }

  next() {
    this.override.set(null);
    this.slot.update((n) => n + 1);
    this.scheduleRotation();
  }
  prev() {
    this.override.set(null);
    this.slot.update((n) => Math.max(0, n - 1 + (this.pool().length || 1)));
    this.scheduleRotation();
  }

  setPaused(paused: boolean) {
    this.paused.set(paused);
    if (!paused) this.scheduleRotation();
  }

  private scheduleRotation() {
    clearTimeout(this.rotateTimer);
    this.rotateTimer = setTimeout(() => {
      if (
        !this.paused() &&
        !this.phase() &&
        !(this.override() && this.override()!.until > Date.now())
      )
        this.slot.update((n) => n + 1);
      this.scheduleRotation();
    }, ROTATE_MS);
  }

  /** عنصر مؤقت فوق التناوب: رسالة الدخول، أو معاينة من صفحة الرسائل */
  announce(
    title: string,
    text: string,
    kind: TickerKind = 'announce',
    source: string | null = null,
    icon: IconName = 'sparkles',
  ) {
    this.override.set({
      item: { key: `announce-${Date.now()}`, kind, icon, title, text, source },
      until: Date.now() + OVERRIDE_MS,
    });
    this.scheduleRotation();
  }

  /** معاينة رسالة من صفحة الإعدادات بشكلها وحركتها في الشريط */
  preview(category: MessageCategory, title: string, text: string, source: string | null) {
    this.announce(
      title,
      text,
      CATEGORY_KIND[category] ?? 'announce',
      source,
      CATEGORY_ICONS[category] ?? 'sparkles',
    );
  }

  setPrefs(patch: Partial<WorkdayPrefs>) {
    this.prefs.update((p) => ({ ...p, ...patch }));
  }
  toggleMuted(category: MessageCategory) {
    this.prefs.update((p) => ({
      ...p,
      muted: p.muted.includes(category)
        ? p.muted.filter((c) => c !== category)
        : [...p.muted, category],
    }));
  }

  /* ---------------- مساعدات ---------------- */

  private lastHealthRound = -1;
  private healthReminder(round: number) {
    if (round === this.lastHealthRound) return;
    const first = this.lastHealthRound === -1;
    this.lastHealthRound = round;
    if (first) return; // عند فتح الصفحة لا نبدأ بتذكير؛ ننتظر الدورة التالية
    const health = this.messages().filter((m) => m.category === MessageCategory.Health);
    const m = health.length ? health[round % health.length] : null;
    const item = m
      ? this.fromMessage(m)
      : {
          key: 'health',
          kind: 'health' as const,
          icon: 'droplet' as const,
          title: 'استراحة قصيرة',
          text: 'اشرب كوب ماء وأرِح عينيك دقيقة.',
        };
    this.override.set({
      item: { ...item, key: `health-${round}` },
      until: Date.now() + OVERRIDE_MS * 2,
    });
  }

  private fromMessage(m: TodayMessage): TickerItem {
    return {
      key: `m-${m.id}`,
      kind: CATEGORY_KIND[m.category] ?? 'greeting',
      icon: CATEGORY_ICONS[m.category] ?? 'sparkles',
      title: m.title,
      text: m.message,
      source: m.source,
    };
  }

  private fromPhase(p: PrayerPhase): TickerItem {
    const name = PRAYER_LABEL[p.prayer];
    const key = `prayer-${p.prayer}-${p.kind}`;
    switch (p.kind) {
      case 'soon':
        return {
          key,
          kind: 'prayer-soon',
          icon: 'mosque',
          title: `اقترب أذان ${name}`,
          text: 'تهيّأ للصلاة، وأنهِ ما بين يديك.',
          target: p.target,
          from: p.from,
        };
      case 'adhan':
        return {
          key,
          kind: 'adhan',
          icon: 'mosque',
          title: `حان الآن موعد أذان ${name}`,
          text: 'اللهم ربّ هذه الدعوة التامة والصلاة القائمة، آتِ محمداً الوسيلة والفضيلة.',
          source: 'رواه البخاري',
          target: p.target,
          from: p.from,
        };
      case 'iqama-wait':
        return {
          key,
          kind: 'iqama-wait',
          icon: 'hourglass',
          title: `إقامة صلاة ${name}`,
          text: 'الدعاء بين الأذان والإقامة لا يُردّ.',
          target: p.target,
          from: p.from,
        };
      case 'iqama':
        return {
          key,
          kind: 'iqama',
          icon: 'mosque',
          title: `أُقيمت صلاة ${name}`,
          text: 'تقبّل الله منا ومنكم.',
          target: p.target,
          from: p.from,
        };
    }
  }

  private fallback(period: WorkdayPeriod): TickerItem {
    const morning = untracked(() => this.minutes()) < 720;
    const name = this.firstName();
    const greet =
      period === WorkdayPeriod.Friday ? 'جمعة مباركة' : morning ? 'صباح الخير' : 'مساء الخير';
    return {
      key: `fallback-${period}`,
      kind: 'greeting',
      icon: morning ? 'sun' : 'moon',
      title: `${greet}${name ? ' يا ' + name : ''}`,
      text: 'نتمنى لك يوماً موفقاً.',
    };
  }

  private summaryText(day: MyDay): string {
    const t = day.tasks;
    const parts: string[] = [];
    if (t.doneToday)
      parts.push(`أنجزت اليوم ${t.doneToday} ${t.doneToday === 1 ? 'مهمة' : 'مهام'}`);
    if (t.inReview) parts.push(`${t.inReview} بانتظار المراجعة`);
    if (t.dueTomorrow)
      parts.push(
        `${t.dueTomorrow} ${t.dueTomorrow === 1 ? 'مهمة مستحقة' : 'مهام مستحقة'} في يوم العمل القادم`,
      );
    if (t.overdue)
      parts.push(
        `${t.overdue} ${t.overdue === 1 ? 'مهمة متأخرة تحتاج' : 'مهام متأخرة تحتاج'} انتباهك`,
      );
    if (!parts.length)
      return t.open
        ? `لديك ${t.open} ${t.open === 1 ? 'مهمة مفتوحة' : 'مهام مفتوحة'}، رتّب أولوياتها للغد.`
        : '';
    return parts.join('، ') + '.';
  }

  private timesFor(dateKey: string): PrayerDay | null {
    const s = this.settings();
    if (!s) return null;
    const [y, m, d] = dateKey.split('-').map(Number);
    const p = s.calcMethodParams;
    const ramadanIsha =
      this.isRamadan() && s.calcMethod === PrayerCalcMethod.UmmAlQura
        ? p.ishaMinutesAfterMaghribInRamadan
        : null;
    return computePrayerDay(y, m, d, {
      latitude: s.latitude,
      longitude: s.longitude,
      utcOffsetMinutes: s.utcOffsetMinutes,
      fajrAngle: p.fajrAngle,
      ishaAngle: p.ishaAngle,
      ishaMinutesAfterMaghrib: ramadanIsha ?? p.ishaMinutesAfterMaghrib,
      asrFactor: s.asrMethod,
      adjust: {
        fajr: s.fajrAdjust,
        sunrise: s.sunriseAdjust,
        dhuhr: s.dhuhrAdjust,
        asr: s.asrAdjust,
        maghrib: s.maghribAdjust,
        isha: s.ishaAdjust,
      },
    });
  }

  private shiftDate(key: string, days: number) {
    const d = new Date(key + 'T00:00:00Z');
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
  }

  /** مواقيت اليوم للوحة التفاصيل */
  readonly schedule = computed(() => {
    const times = this.prayerTimes();
    if (!times) return [];
    const iq = this.iqamaMinutes();
    const now = this.minutes();
    const next = nextPrayer(now, times);
    const keys: PrayerKey[] = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'];
    return keys.map((k) => ({
      key: k,
      label: PRAYER_LABEL[k],
      adhan: times[k],
      iqama: (PRAYERS as readonly string[]).includes(k) ? times[k] + (iq[k] ?? 0) : null,
      passed: times[k] <= now,
      next: next?.prayer === k,
    }));
  });
}

/** نغمة هادئة قصيرة (بلا ملف صوتي): نغمتان للاقتراب، ثلاث للأذان، واحدة طويلة للإقامة */
function chime(kind: string) {
  try {
    const AudioCtx =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = kind === 'adhan' ? [659, 784, 988] : kind === 'iqama' ? [784] : [587, 784];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const t = ctx.currentTime + i * 0.32;
      const len = kind === 'iqama' ? 1.4 : 0.6;
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(0.12, t + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + len);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + len + 0.05);
    });
    setTimeout(() => ctx.close(), 3000);
  } catch {
    /* المتصفح يمنع الصوت قبل أي تفاعل */
  }
}
