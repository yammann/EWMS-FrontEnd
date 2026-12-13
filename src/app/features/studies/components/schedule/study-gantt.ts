import {
  Component,
  DestroyRef,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { ProjectStage, StageTask } from '../../data-access/studies.models';
import {
  FOOT_H,
  HEAD_H,
  Month,
  Placed,
  Row,
  Tick,
  Zoom,
  axisRange,
  buildRows,
  dateText,
  dayWidth,
  fridayXs,
  monthBands,
  placeRows,
  rightEdge,
  splitLatinTail,
  toDay,
  todayDay,
  visibleRows,
  weekTicks,
} from '../../utils/gantt-layout';
import { SearchSelect, SelectOption } from '@shared/ui/search-select';

const ZOOMS: { key: Zoom; label: string }[] = [
  { key: 'week', label: 'أسبوع' },
  { key: 'month', label: 'شهر' },
  { key: 'quarter', label: 'ربع' },
];
const TIP_W = 250;
const COMPACT_QUERY = '(max-width: 640px)';
/** مشروع بمهام أكثر من هذا يُفتح بمراحله مطويّة (رسم آلاف الصفوف في SVG يثقل الصفحة): يفتح المستخدم ما يريد */
const AUTO_COLLAPSE_TASKS = 200;

/**
 * مخطط Gantt للمشروع (SVG يدوي، RTL): الأسماء في عمود ثابت لا يتحرك مع التمرير الأفقي، والزمن يجري من اليمين إلى اليسار.
 * - المراحل المرتبطة بمستند (طلب، تكليف، رد، أمر بدء) معالم ◆ في تاريخ مستندها؛ مراحل العمل أشرطة أسمك من أشرطة المهام.
 * - الحالة بالشكل: مغلقة صلبة، جارية بتعبئة إنجاز، لم تبدأ بإطار منقّط، متأخرة بتهشير أحمر.
 * - نسبة الإنجاز داخل الشريط فقط (إن اتسع)، وباقي التفاصيل في بطاقة عند التأشير أو التركيز بالمفتاح.
 * - المحور بأسماء الشهور وأسابيع وتظليل الجمعة وخط «اليوم»؛ تكبير (أسبوع/شهر/ربع)، طيّ المراحل، وفلتر «المتأخر فقط» و«حسب القسم».
 * - الجوال (≤ 640px): قائمة مبسّطة بالمراحل وشريط إنجاز لكل منها (والمهام بالفتح).
 * - وضع الطباعة (`printMode` + `fit`): بلا أدوات ولا تمرير، ويُضبط عرض اليوم ليتسع المخطط في عرض الورقة.
 */
@Component({
  selector: 'app-study-gantt',
  imports: [SearchSelect, SelectOption, RouterLink],
  templateUrl: './study-gantt.html',
  styleUrl: './study-gantt.scss',
})
export class StudyGantt {
  stages = input.required<ProjectStage[]>();
  tasks = input<StageTask[]>([]);
  /** حدّا المشروع المخططان (يوسّعان المحور إن خرجت عنهما المراحل) */
  projectStart = input<string | null>(null);
  projectEnd = input<string | null>(null);
  /** معرّف المشروع: يُظهر زر الطباعة */
  projectId = input<number | null>(null);
  /** وضع الطباعة: بلا أدوات ولا تمرير ولا تلميحات */
  printMode = input(false);
  /** عرض الورقة المتاح للمحور بالبكسل: يُضبط عرض اليوم ليتسع المخطط كله (مع printMode) */
  fit = input<number | null>(null);
  /** إظهار المهام (الطباعة تُظهر المراحل وحدها افتراضياً ليتسع المخطط في صفحة) */
  tasksVisible = input(true);

  private scroller = viewChild<ElementRef<HTMLElement>>('scroller');
  private wrap = viewChild<ElementRef<HTMLElement>>('wrap');

  readonly zooms = ZOOMS;
  readonly headH = HEAD_H;
  readonly todayText = (() => {
    const n = new Date();
    return `${n.getDate()}/${n.getMonth() + 1}`;
  })();

  zoom = signal<Zoom>('month');
  lateOnly = signal(false);
  dept = signal('');
  compact = signal(false);
  /** مراحل مطويّة (تظهر بلا مهامها) */
  private collapsed = signal<ReadonlySet<number>>(new Set());
  hoverKey = signal<string | null>(null);
  tip = signal<{ row: Placed; x: number; y: number } | null>(null);
  private scrolled = false;
  private compactInit = false;
  private largeInit = false;

  isCollapsed = (stageId: number) => this.collapsed().has(stageId);
  toggle(stageId: number) {
    this.collapsed.update((s) => {
      const n = new Set(s);
      n.has(stageId) ? n.delete(stageId) : n.add(stageId);
      return n;
    });
  }

  /** كل الصفوف قبل الطي والفلاتر: معلم لكل مرحلة مستند، مرحلة عمل ثم مهامها */
  all = computed<Row[]>(() => buildRows(this.stages(), this.tasks(), todayDay()));

  /** الأقسام المسؤولة عن المراحل (لفلتر «حسب القسم») */
  depts = computed(() =>
    [
      ...new Set(
        this.all()
          .filter((r) => r.kind === 'stage' && r.dept)
          .map((r) => r.dept),
      ),
    ].sort((a, b) => a.localeCompare(b, 'ar')),
  );
  filtersActive = computed(() => !!this.dept() || this.lateOnly());
  clearFilters() {
    this.dept.set('');
    this.lateOnly.set(false);
  }

  /**
   * الصفوف الظاهرة: الفلاتر ثم الطي. فلتر القسم يُبقي مراحل ذلك القسم بمهامها؛ و«المتأخر فقط» يُبقي المرحلة المتأخرة
   * أو التي فيها مهمة متأخرة (والمتأخر من مهامها). وأي فلتر فعّال يُخفي معالم المستندات ليتركّز العرض.
   */
  rows = computed<Row[]>(() =>
    visibleRows(this.all(), {
      dept: this.dept(),
      lateOnly: this.lateOnly(),
      collapsed: this.collapsed(),
      tasksVisible: this.tasksVisible(),
    }),
  );
  anyTasks = computed(() => this.all().some((r) => r.kind === 'task'));
  allCollapsed = computed(() => {
    const ids = this.all()
      .filter((r) => r.kind === 'stage' && r.hasTasks)
      .map((r) => r.stageId);
    return ids.length > 0 && ids.every((id) => this.collapsed().has(id));
  });
  toggleAll() {
    const ids = this.all()
      .filter((r) => r.kind === 'stage' && r.hasTasks)
      .map((r) => r.stageId);
    this.collapsed.set(this.allCollapsed() ? new Set() : new Set(ids));
  }

  /** مدى المحور: أبكر تاريخ إلى أبعده (مع هامش)، ويشمل اليوم إن كان قريباً من المدى */
  private range = computed(() =>
    axisRange(this.all(), toDay(this.projectStart()), toDay(this.projectEnd()), todayDay()),
  );
  /** عرض اليوم: من التكبير المختار، أو يُحسب ليتسع المحور في عرض الورقة عند الطباعة */
  dayW = computed(() =>
    dayWidth(this.zoom(), this.range()?.span ?? 14, this.fit(), this.printMode()),
  );
  W = computed(() => (this.range()?.span ?? 14) * this.dayW());
  labelW = computed(() => (this.printMode() ? 190 : 250));

  /** يفصل الذيل اللاتيني الأخير («(Concept)» أو «BIM») عن بقية الاسم ليبقى كاملاً عند الاقتطاع */
  parts(label: string) {
    return splitLatinTail(label);
  }

  /** الحافة اليمنى لخلية يوم (الزمن يجري يميناً ← يساراً) */
  private xr(day: number) {
    return rightEdge(this.range()!, this.W(), this.dayW(), day);
  }

  placed = computed<Placed[]>(() => {
    const r = this.range();
    return r ? placeRows(this.rows(), r, this.W(), this.dayW()) : [];
  });
  bodyH = computed(() => this.placed().reduce((s, p) => s + p.h, 0));
  bodyBottom = computed(() => HEAD_H + this.bodyH());
  totalH = computed(() => this.bodyBottom() + FOOT_H);
  barH = (r: Placed) => (r.kind === 'stage' ? 16 : 12);
  diamond = (cx: number, cy: number) =>
    `${cx},${cy - 7} ${cx + 7},${cy} ${cx},${cy + 7} ${cx - 7},${cy}`;

  hasToday = computed(() => this.todayX() != null);
  todayX = computed(() => {
    const r = this.range(),
      t = todayDay();
    return r && t >= r.min && t <= r.max ? this.xr(t) - this.dayW() / 2 : null;
  });

  months = computed<Month[]>(() => {
    const r = this.range();
    return r ? monthBands(r, this.W(), this.dayW()) : [];
  });
  /** بدايات الأسابيع (الأحد) برقم اليوم من الشهر */
  weeks = computed<Tick[]>(() => {
    const r = this.range();
    return r ? weekTicks(r, this.W(), this.dayW()) : [];
  });
  fridays = computed(() => {
    const r = this.range();
    return r ? fridayXs(r, this.W(), this.dayW()) : [];
  });
  undated = computed(() =>
    this.all()
      .filter((r) => r.kind === 'stage' && (r.start == null || r.end == null))
      .map((r) => r.label),
  );

  dateText = dateText;

  // ─────────── بطاقة التلميح ───────────
  showTip(row: Placed, ev: MouseEvent) {
    if (!this.printMode()) this.tip.set({ row, ...this.tipPos(ev.clientX, ev.clientY) });
  }
  moveTip(ev: MouseEvent) {
    const t = this.tip();
    if (t) this.tip.set({ ...t, ...this.tipPos(ev.clientX, ev.clientY) });
  }
  /** عند التركيز بالمفتاح: بجوار الشريط */
  focusTip(row: Placed, ev: FocusEvent) {
    const b = (ev.target as SVGGraphicsElement).getBoundingClientRect();
    this.tip.set({ row, ...this.tipPos(b.left + b.width / 2, b.bottom) });
  }
  private tipPos(clientX: number, clientY: number) {
    const box = this.wrap()?.nativeElement.getBoundingClientRect();
    if (!box) return { x: 0, y: 0 };
    let x = clientX - box.left + 14,
      y = clientY - box.top + 16;
    if (x + TIP_W > box.width) x = Math.max(4, clientX - box.left - TIP_W - 14);
    if (y + 130 > box.height) y = Math.max(4, clientY - box.top - 130);
    return { x, y };
  }

  // ─────────── التكبير والتمرير إلى اليوم ───────────
  setZoom(z: Zoom) {
    this.zoom.set(z);
    requestAnimationFrame(() => this.scrollToToday(false));
  }

  constructor() {
    // عرض الجوال: يتبدّل مع عرض الشاشة، وأول مرة تُطوى المراحل لتبقى القائمة قصيرة
    const mq = window.matchMedia?.(COMPACT_QUERY);
    const apply = () => {
      this.compact.set(!!mq?.matches);
      if (mq?.matches && !this.compactInit) {
        this.compactInit = true;
        untracked(() =>
          this.collapsed.set(
            new Set(
              this.all()
                .filter((r) => r.kind === 'stage' && r.hasTasks)
                .map((r) => r.stageId),
            ),
          ),
        );
      }
    };
    mq?.addEventListener('change', apply);
    inject(DestroyRef).onDestroy(() => mq?.removeEventListener('change', apply));
    effect(() => {
      this.all();
      untracked(apply);
    });
    // مشروع كبير: المراحل مطويّة أولاً (مرة واحدة) فلا تُرسم كل المهام دفعة واحدة
    effect(() => {
      const rows = this.all();
      if (
        this.largeInit ||
        this.printMode() ||
        rows.filter((r) => r.kind === 'task').length <= AUTO_COLLAPSE_TASKS
      )
        return;
      this.largeInit = true;
      untracked(() =>
        this.collapsed.set(
          new Set(rows.filter((r) => r.kind === 'stage' && r.hasTasks).map((r) => r.stageId)),
        ),
      );
    });

    effect(() => {
      const el = this.scroller()?.nativeElement;
      this.range();
      if (el && !this.scrolled && !this.printMode())
        untracked(() =>
          requestAnimationFrame(() => {
            this.scrollToToday(false);
            this.scrolled = true;
          }),
        );
    });
  }

  /** يوسّط اليوم في الإطار (الحاوية RTL: الصفر عند اليمين والتمرير يسارياً سالب) */
  scrollToToday(smooth: boolean) {
    const el = this.scroller()?.nativeElement,
      x = this.todayX();
    if (!el) return;
    const fromRight = x == null ? 0 : this.W() - x;
    const max = Math.max(0, this.W() - el.clientWidth);
    const target = Math.min(max, Math.max(0, fromRight - el.clientWidth / 2));
    el.scrollTo?.({ left: -target, behavior: smooth ? 'smooth' : 'auto' });
  }
}
