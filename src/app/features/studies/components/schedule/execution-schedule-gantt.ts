import {
  Component,
  DestroyRef,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { searchMatcher } from '@core/utils/text-search';
import { Icon } from '@shared/ui/icon';
import { SearchSelect, SelectOption } from '@shared/ui/search-select';
import { StudyScheduleTimeline } from '../../data-access/studies.models';
import {
  HEAD_H,
  FOOT_H,
  Zoom,
  ZOOM_W,
  fmtDay,
  fridayXs,
  monthBands,
  rightEdge,
  toDay,
  todayDay,
  weekTicks,
} from '../../utils/gantt-layout';
import {
  AUTO_LEVEL_TASKS,
  PlacedScheduleRow,
  SCHEDULE_ROW_H,
  ScheduleRow,
  ancestorsOf,
  buildScheduleRows,
  collapseToLevel,
  deepestLevel,
  durationText,
  placeScheduleRows,
  scheduleAxis,
  scheduleDateText,
  scheduleLinks,
  slipText,
  visibleScheduleRows,
} from '../../utils/schedule-layout';

const ZOOMS: { key: Zoom; label: string }[] = [
  { key: 'week', label: 'أسبوع' },
  { key: 'month', label: 'شهر' },
  { key: 'quarter', label: 'ربع' },
];
const COMPACT_QUERY = '(max-width: 640px)';
const TIP_W = 260;

/**
 * الجدول الزمني لتنفيذ المشروع من ملف XML (Primavera P6 أو MS Project) تفاعلياً (SVG يدوي، RTL — الزمن يجري من اليمين إلى اليسار):
 * - شجرة WBS بالطي والفتح، و«حتى المستوى»، وبحث في الاسم وWBS والموارد، و«الحرجة فقط» و«المتأخرة فقط».
 * - المهام أشرطة بتعبئة نسبة الإنجاز (الحرجة بالأحمر)، والملخّصة أقواس، والمعالم ◆؛ خط الأساس شريط رفيع تحتها،
 *   وأسهم الارتباطات (FS/SS/FF/SF) بين الظاهر، وخطّا «اليوم» و«تاريخ الحالة».
 * - تأشير = بطاقة مختصرة؛ نقر أو Enter = تفاصيل المهمة تحت المخطط بسابقاتها ولاحقاتها (يُنتقل إليها بالنقر) ويُبرز ارتباطها.
 * - الجوال: قائمة بالشجرة وشريط إنجاز لكل مهمة.
 */
@Component({
  selector: 'app-execution-schedule-gantt',
  imports: [Icon, SearchSelect, SelectOption],
  templateUrl: './execution-schedule-gantt.html',
  styleUrl: './execution-schedule-gantt.scss',
})
export class ExecutionScheduleGantt {
  timeline = input.required<StudyScheduleTimeline>();

  private scroller = viewChild<ElementRef<HTMLElement>>('scroller');
  private wrap = viewChild<ElementRef<HTMLElement>>('wrap');
  private host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly zooms = ZOOMS;
  readonly headH = HEAD_H;
  readonly rowH = SCHEDULE_ROW_H;
  readonly today = todayDay();

  zoom = signal<Zoom>('month');
  query = signal('');
  criticalOnly = signal(false);
  lateOnly = signal(false);
  showLinks = signal(true);
  showBaseline = signal(true);
  compact = signal(false);
  collapsed = signal<ReadonlySet<number>>(new Set());
  /** المستوى المختار من «حتى المستوى» (0 = الكل)؛ الطي بعده يدوي */
  level = signal(0);
  hoverUid = signal<number | null>(null);

  /** يوم قياس التأخر: تاريخ الحالة في الملف، أو اليوم إن لم يذكره */
  asOf = computed(() => toDay(this.timeline().statusDate) ?? this.today);
  all = computed<ScheduleRow[]>(() => buildScheduleRows(this.timeline().tasks, this.asOf()));
  /** ملف جديد يلغي التحديد والتلميح */
  selectedUid = linkedSignal<ScheduleRow[], number | null>({
    source: this.all,
    computation: () => null,
  });
  tip = linkedSignal<ScheduleRow[], { row: PlacedScheduleRow; x: number; y: number } | null>({
    source: this.all,
    computation: () => null,
  });
  byUid = computed(() => new Map(this.all().map((r) => [r.uid, r])));
  levels = computed(() => Array.from({ length: deepestLevel(this.all()) }, (_, i) => i + 1));
  hasBaseline = computed(() => this.all().some((r) => r.baselineEnd != null));
  /** عرض عمود WBS من أطول رمز (رموز P6 برمز المشروع مثل M500.6.1، وWBS عميق في MS Project)، بين 46 و110 بكسل */
  wbsWidth = computed(() =>
    Math.min(
      110,
      Math.max(46, 6.5 * Math.max(0, ...this.all().map((r) => r.task.wbs?.length ?? 0)) + 6),
    ),
  );
  hasLinks = computed(() => this.all().some((r) => r.task.predecessors.length));
  hasCritical = computed(() => this.all().some((r) => r.task.isCritical && !r.hasChildren));
  anySummary = computed(() => this.all().some((r) => r.hasChildren));
  filtersActive = computed(() => !!this.query().trim() || this.criticalOnly() || this.lateOnly());

  rows = computed(() => {
    const q = this.query().trim();
    const matcher = q ? searchMatcher(q) : null;
    return visibleScheduleRows(this.all(), {
      collapsed: this.collapsed(),
      criticalOnly: this.criticalOnly(),
      lateOnly: this.lateOnly(),
      match: matcher ? (r) => matcher(r.task.name, r.task.wbs, r.task.resources) : null,
    });
  });

  private range = computed(() => {
    const t = this.timeline();
    return scheduleAxis(this.all(), [toDay(t.statusDate)], this.today);
  });
  dayW = computed(() => ZOOM_W[this.zoom()]);
  W = computed(() => (this.range()?.span ?? 14) * this.dayW());
  placed = computed<PlacedScheduleRow[]>(() => {
    const r = this.range();
    return r ? placeScheduleRows(this.rows(), r, this.W(), this.dayW()) : [];
  });
  bodyBottom = computed(() => HEAD_H + this.placed().length * SCHEDULE_ROW_H);
  totalH = computed(() => this.bodyBottom() + FOOT_H);
  links = computed(() => (this.showLinks() && !this.compact() ? scheduleLinks(this.placed()) : []));
  months = computed(() => {
    const r = this.range();
    return r ? monthBands(r, this.W(), this.dayW()) : [];
  });
  weeks = computed(() => {
    const r = this.range();
    return r ? weekTicks(r, this.W(), this.dayW()) : [];
  });
  fridays = computed(() => {
    const r = this.range();
    return r ? fridayXs(r, this.W(), this.dayW()) : [];
  });
  todayX = computed(() => this.lineX(this.today));
  statusX = computed(() => {
    const s = toDay(this.timeline().statusDate);
    return s == null || s === this.today ? null : this.lineX(s);
  });
  /** نص «تاريخ الحالة» يُزاح عن شارة «اليوم» إلى جهته حين يقترب الخطّان كي لا تغطيه */
  statusLabel = computed(() => {
    const s = this.statusX(),
      t = this.todayX();
    if (s == null) return null;
    if (t == null || Math.abs(s - t) > 60) return { x: s, anchor: 'middle' };
    return s > t
      ? { x: Math.max(s, t + 26), anchor: 'start' }
      : { x: Math.min(s, t - 26), anchor: 'end' };
  });

  /** التفاصيل: المهمة المختارة وسابقاتها ولاحقاتها */
  selected = computed(() => {
    const id = this.selectedUid();
    return id == null ? null : (this.byUid().get(id) ?? null);
  });
  successors = computed(() => {
    const id = this.selectedUid();
    return id == null
      ? []
      : this.all().filter((r) => r.task.predecessors.some((p) => p.uid === id));
  });
  /** صفوف مرتبطة بالمختارة (لإبرازها) */
  related = computed(() => {
    const s = this.selected();
    return new Set(
      s ? [...s.task.predecessors.map((p) => p.uid), ...this.successors().map((r) => r.uid)] : [],
    );
  });

  dateText = scheduleDateText;
  durationText = durationText;
  slipText = slipText;
  fmtDay = fmtDay;
  toDayOf = toDay;
  nameOf = (uid: number) => this.byUid().get(uid)?.task.name ?? `مهمة ${uid}`;
  pathOf = (r: ScheduleRow) => ancestorsOf(r, this.byUid()).join(' ‹ ');
  isCollapsed = (uid: number) => this.collapsed().has(uid);
  diamond = (cx: number, cy: number) =>
    `${cx},${cy - 7} ${cx + 7},${cy} ${cx},${cy + 7} ${cx - 7},${cy}`;
  /** قوس المهمة الملخّصة: شريط رفيع بطرفين نازلين */
  bracket = (r: PlacedScheduleRow) => {
    const x1 = r.right,
      x0 = r.right - r.w,
      y = r.cy - 5;
    return `M${x1},${y + 10}L${x1},${y}L${x0},${y}L${x0},${y + 10}L${x0 + 5},${y + 6}L${x1 - 5},${y + 6}Z`;
  };

  constructor() {
    const mq = window.matchMedia?.(COMPACT_QUERY);
    const apply = () => this.compact.set(!!mq?.matches);
    apply();
    mq?.addEventListener('change', apply);
    inject(DestroyRef).onDestroy(() => mq?.removeEventListener('change', apply));

    // مخطط كبير: يُفتح حتى المستوى الثاني (أو الأول إن بقي كبيراً)، ويتجدد مع كل ملف جديد
    effect(() => {
      const rows = this.all();
      untracked(() => {
        let level = 0;
        if (rows.length > AUTO_LEVEL_TASKS)
          level = rows.filter((r) => r.level <= 2).length > AUTO_LEVEL_TASKS ? 1 : 2;
        this.setLevel(level);
        requestAnimationFrame(() => this.scrollToToday(false));
      });
    });
  }

  setLevel(level: number) {
    this.level.set(level);
    this.collapsed.set(collapseToLevel(this.all(), level));
  }
  toggle(uid: number) {
    this.collapsed.update((s) => {
      const n = new Set(s);
      n.has(uid) ? n.delete(uid) : n.add(uid);
      return n;
    });
  }
  expandAll() {
    this.setLevel(0);
  }
  clearFilters() {
    this.query.set('');
    this.criticalOnly.set(false);
    this.lateOnly.set(false);
  }
  setZoom(z: Zoom) {
    this.zoom.set(z);
    requestAnimationFrame(() => this.scrollToToday(false));
  }

  /** اختيار مهمة (من الشريط أو الاسم أو قائمة الارتباطات): تُفتح آباؤها إن كانت مطويّة ويُمرَّر إليها */
  select(uid: number, reveal = false) {
    if (this.selectedUid() === uid && !reveal) {
      this.selectedUid.set(null);
      return;
    }
    this.selectedUid.set(uid);
    if (!reveal) return;
    const open = new Set(this.collapsed());
    for (let p = this.byUid().get(uid); p?.parentUid != null; p = this.byUid().get(p.parentUid))
      open.delete(p.parentUid);
    this.collapsed.set(open);
    if (!this.rows().some((r) => r.uid === uid)) this.clearFilters();
    requestAnimationFrame(() => {
      this.host.nativeElement
        .querySelector(`[data-uid="${uid}"]`)
        ?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      this.scrollToX(this.placed().find((r) => r.uid === uid)?.right ?? null, true);
    });
  }

  key(ev: KeyboardEvent, uid: number) {
    if (ev.key === 'Enter' || ev.key === ' ') {
      ev.preventDefault();
      this.select(uid);
    }
  }

  // ─────────── بطاقة التأشير ───────────
  showTip(row: PlacedScheduleRow, ev: MouseEvent) {
    this.hoverUid.set(row.uid);
    this.tip.set({ row, ...this.tipPos(ev.clientX, ev.clientY) });
  }
  moveTip(ev: MouseEvent) {
    const t = this.tip();
    if (t) this.tip.set({ ...t, ...this.tipPos(ev.clientX, ev.clientY) });
  }
  hideTip() {
    this.hoverUid.set(null);
    this.tip.set(null);
  }
  private tipPos(clientX: number, clientY: number) {
    const box = this.wrap()?.nativeElement.getBoundingClientRect();
    if (!box) return { x: 0, y: 0 };
    let x = clientX - box.left + 14,
      y = clientY - box.top + 16;
    if (x + TIP_W > box.width) x = Math.max(4, clientX - box.left - TIP_W - 14);
    if (y + 120 > box.height) y = Math.max(4, clientY - box.top - 120);
    return { x, y };
  }

  // ─────────── التمرير ───────────
  private lineX(day: number) {
    const r = this.range();
    return r && day >= r.min && day <= r.max
      ? rightEdge(r, this.W(), this.dayW(), day) - this.dayW() / 2
      : null;
  }
  scrollToToday(smooth: boolean) {
    this.scrollToX(this.todayX() ?? this.placed()[0]?.right ?? null, smooth);
  }
  /** يوسّط موضعاً في الإطار (الحاوية RTL: الصفر عند اليمين والتمرير يسارياً سالب) */
  private scrollToX(x: number | null, smooth: boolean) {
    const el = this.scroller()?.nativeElement;
    if (!el || x == null) return;
    const max = Math.max(0, this.W() - el.clientWidth);
    const target = Math.min(max, Math.max(0, this.W() - x - el.clientWidth / 2));
    el.scrollTo?.({ left: -target, behavior: smooth ? 'smooth' : 'auto' });
  }
}
