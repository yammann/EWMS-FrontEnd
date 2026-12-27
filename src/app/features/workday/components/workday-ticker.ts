import { Component, ElementRef, computed, effect, inject, signal, viewChild } from '@angular/core';
import { Icon } from '@shared/ui/icon';
import { CATEGORY_LABELS, MessageCategory } from '../data-access/workday.models';
import { TickerItem, WorkdayCompanion } from '../data-access/workday-companion.service';
import { dateLine, formatDigits, formatTwo } from './workday-format';

/** التصنيفات التي يستطيع المستخدم كتمها (الترحيب والختام جزء من الشريط نفسه) */
const MUTABLE: MessageCategory[] = [
  MessageCategory.Dhikr,
  MessageCategory.Hadith,
  MessageCategory.WorkTip,
  MessageCategory.Motivation,
  MessageCategory.Health,
];

/** حركة الدخول لكل نوع (الأصناف في workday-ticker.scss) */
const ENTER: Record<TickerItem['kind'], string> = {
  greeting: 'in-rise',
  announce: 'in-rise',
  'welcome-back': 'in-rise',
  dhikr: 'in-glow',
  hadith: 'in-glow',
  tip: 'in-slide',
  motivation: 'in-slide',
  health: 'in-drop',
  farewell: 'in-sunset',
  summary: 'in-sunset',
  holiday: 'in-swing',
  'prayer-soon': 'in-slide',
  adhan: 'in-adhan',
  'iqama-wait': 'in-flip',
  iqama: 'in-calm',
};

/** سرعة الانزلاق (بكسل في الثانية) والمسافة بين نهاية النص وتكراره */
const MARQUEE_SPEED = 38;
const MARQUEE_GAP = 64;
/** ننتظر انتهاء حركة الدخول قبل قياس النص */
const MEASURE_DELAY = 900;

/**
 * «رفيق الدوام» في وسط الشريط العلوي (2026-12-06): العبارة الحالية بلا إطار، بحركة دخول تناسب نوعها.
 * العبارة الأطول من مكانها تنزلق باستمرار (بتكرارها) مع تلاشٍ خفيف على الطرفين، وتتوقف عند مرور المؤشر.
 * الضغط يفتح نافذة العبارة: نصها كاملاً، التنقل بين رسائل الفترة، ملخص اليوم، وخيارات الكتم.
 * مواقيت الصلاة في زرها المستقل (WorkdayPrayerChip). كل الحركات تتوقف مع «تقليل الحركة».
 */
@Component({
  selector: 'app-workday-ticker',
  imports: [Icon],
  templateUrl: './workday-ticker.html',
  styleUrls: ['./workday-ticker.scss', './workday-panel.scss'],
  host: { '(document:click)': 'onDocumentClick($event)', '(document:keydown.escape)': 'close()' },
})
export class WorkdayTicker {
  protected c = inject(WorkdayCompanion);
  private host = inject(ElementRef<HTMLElement>);

  protected open = signal(false);
  protected item = this.c.current;
  /** مصفوفة بعنصر واحد: تغيّر المفتاح يعيد إنشاء الشريحة فتعمل حركتا الخروج والدخول معاً */
  protected shown = computed(() => {
    const i = this.item();
    return i ? [i] : [];
  });
  protected enterClass = (i: TickerItem) => `slide-enter ${ENTER[i.kind]}`;
  /** النص أطول من مكانه: يُكرَّر وينزلق */
  protected marquee = signal(false);

  /** العدّاد في مراحل الصلاة، وأرقامه منفصلة لحركة القلب */
  protected countdown = computed(() => {
    const i = this.item();
    if (i?.target == null || !['prayer-soon', 'adhan', 'iqama-wait'].includes(i.kind)) return null;
    const s = Math.max(0, Math.ceil((i.target - this.c.minutes()) * 60));
    const h = Math.floor(s / 3600),
      m = Math.floor((s % 3600) / 60),
      sec = s % 60;
    return [
      ...(h
        ? `${formatDigits(h)}:${formatTwo(m)}:${formatTwo(sec)}`
        : `${formatTwo(m)}:${formatTwo(sec)}`),
    ];
  });
  protected progress = computed(() => {
    const i = this.item();
    if (i?.target == null || i.from == null || i.target <= i.from) return null;
    return Math.min(1, Math.max(0, (this.c.minutes() - i.from) / (i.target - i.from)));
  });

  protected position = this.c.position;
  protected myDay = this.c.myDay;
  protected prefs = this.c.prefs;
  protected mutable = MUTABLE.map((c) => ({ id: c, label: CATEGORY_LABELS[c] }));
  protected date = computed(() => dateLine(this.c.orgNow()));

  private box = viewChild<ElementRef<HTMLElement>>('box');
  private first = viewChild<ElementRef<HTMLElement>>('first');
  /** أثناء العدّ يتجدد كائن العبارة كل ثانية ومفتاحه ثابت: القياس يتبع المفتاح وحده، وإلا انقطع الانزلاق كل ثانية */
  private itemKey = computed(() => this.item()?.key);

  constructor() {
    this.c.start();
    // بعد دخول كل عبارة: نقيسها، فإن كانت أطول من مكانها تبدأ بالانزلاق. ويُعاد القياس مع تغيّر عرض الشاشة
    effect((onCleanup) => {
      const key = this.itemKey();
      const box = this.box()?.nativeElement;
      const text = this.first()?.nativeElement;
      this.marquee.set(false);
      if (!key || !box || !text) return;
      let observer: ResizeObserver | undefined;
      const timer = setTimeout(() => {
        this.measure(box, text);
        if (typeof ResizeObserver !== 'function') return;
        observer = new ResizeObserver(() => this.measure(box, text));
        observer.observe(box);
        observer.observe(text);
      }, MEASURE_DELAY);
      onCleanup(() => {
        clearTimeout(timer);
        observer?.disconnect();
      });
    });
  }

  private measure(box: HTMLElement, text: HTMLElement) {
    const overflow = text.scrollWidth > box.clientWidth + 4;
    if (overflow) {
      const loop = text.scrollWidth + MARQUEE_GAP;
      box.style.setProperty('--loop', `${loop}px`);
      box.style.setProperty('--gap', `${MARQUEE_GAP}px`);
      box.style.setProperty('--loop-time', `${(loop / MARQUEE_SPEED).toFixed(1)}s`);
    }
    this.marquee.set(overflow);
  }

  protected isMuted(c: MessageCategory) {
    return this.prefs().muted.includes(c);
  }
  protected toggleMuted(c: MessageCategory) {
    this.c.toggleMuted(c);
  }

  protected toggle() {
    this.open.update((v) => !v);
    this.c.setPaused(this.open());
  }
  protected close() {
    this.open.set(false);
    this.c.setPaused(false);
  }
  protected next(e: Event) {
    e.stopPropagation();
    this.c.next();
  }
  protected prev(e: Event) {
    e.stopPropagation();
    this.c.prev();
  }
  protected hover(on: boolean) {
    this.c.setPaused(on || this.open());
  }

  protected onDocumentClick(event: Event) {
    if (this.open() && !this.host.nativeElement.contains(event.target as Node)) this.close();
  }
}
