import { StudyScheduleTask } from '../data-access/studies.models';
import { AxisRange, HEAD_H, axisAround, fmtDay, rightEdge, toDay } from './gantt-layout';

/**
 * حسابات الجدول الزمني لتنفيذ المشروع المرفوع من Primavera P6 أو MS Project (بلا Angular): شجرة المهام (WBS) والطي والفلاتر، مدى المحور، المواضع،
 * وأسهم الارتباطات. المحور والشهور والأسابيع من gantt-layout نفسه (الزمن يجري من اليمين إلى اليسار).
 * المكوّن ExecutionScheduleGantt يحمل الإشارات والرسم فقط.
 */

export const SCHEDULE_ROW_H = 30;
/** أكثر من هذا من المهام: يُفتح المخطط حتى المستوى الثاني فقط (رسم آلاف الصفوف في SVG يثقل الصفحة) */
export const AUTO_LEVEL_TASKS = 300;
/** المسافة الأفقية لخروج السهم من شريطه ودخوله في الشريط التالي */
const LINK_GAP = 8;

export type ScheduleState = 'done' | 'active' | 'todo' | 'late';

export interface ScheduleRow {
  uid: number;
  level: number;
  parentUid: number | null;
  hasChildren: boolean;
  /** أيام من 1970 (المحور)؛ المعلم بداية ونهاية واحدة */
  start: number | null;
  end: number | null;
  baselineStart: number | null;
  baselineEnd: number | null;
  state: ScheduleState;
  /** انزياح النهاية عن خط الأساس بالأيام (موجب = تأخر)، أو null بلا خط أساس */
  slip: number | null;
  task: StudyScheduleTask;
}

export interface PlacedScheduleRow extends ScheduleRow {
  y: number;
  cy: number;
  /** الشريط: الحافة اليمنى (البداية)، العرض، عرض الإنجاز */
  right: number;
  w: number;
  fillW: number;
  /** شريط خط الأساس تحته (إن وُجد) */
  baseRight: number;
  baseW: number;
}

export interface ScheduleLink {
  key: string;
  from: number;
  to: number;
  d: string;
  critical: boolean;
}

export interface ScheduleFilter {
  collapsed: ReadonlySet<number>;
  /** دالة مطابقة البحث (null = بلا بحث) */
  match: ((row: ScheduleRow) => boolean) | null;
  criticalOnly: boolean;
  lateOnly: boolean;
}

/**
 * الصفوف بترتيب الملف (ترتيب الشجرة كما يعرضها البرنامج) مع الأب والأبناء من مستوى المخطط.
 * asOf = يوم القياس: المهمة «متأخرة» إن انتهى موعدها قبله ولم تكتمل. يمرّره المكوّن تاريخَ الحالة في الملف
 * (Data Date في P6، Status Date في MS Project) أو اليوم إن لم يذكره — فمخطط لم يُحدَّث تقدّمه لا يظهر كله متأخراً.
 */
export function buildScheduleRows(
  tasks: readonly StudyScheduleTask[],
  asOf: number,
): ScheduleRow[] {
  const rows: ScheduleRow[] = [];
  const stack: ScheduleRow[] = [];
  for (const task of tasks) {
    while (stack.length && stack[stack.length - 1].level >= task.outlineLevel) stack.pop();
    const parent = stack[stack.length - 1] ?? null;
    if (parent) parent.hasChildren = true;

    let start = toDay(task.start),
      end = toDay(task.finish);
    if (task.isMilestone) start = end = end ?? start;
    else if (start != null && end != null && end < start) end = start;
    const baselineEnd = toDay(task.baselineFinish);
    const done = task.percentComplete >= 100;
    const state: ScheduleState = done
      ? 'done'
      : end != null && end < asOf
        ? 'late'
        : task.percentComplete > 0 || task.actualStart
          ? 'active'
          : 'todo';

    const row: ScheduleRow = {
      uid: task.uid,
      level: task.outlineLevel,
      parentUid: parent?.uid ?? null,
      hasChildren: false,
      start,
      end,
      baselineStart: toDay(task.baselineStart),
      baselineEnd,
      state,
      slip: baselineEnd != null && end != null ? end - baselineEnd : null,
      task,
    };
    rows.push(row);
    stack.push(row);
  }
  return rows;
}

/** المهام الملخّصة التي تُطوى ليظهر المخطط حتى المستوى level (0 = لا طيّ: الكل ظاهر) */
export function collapseToLevel(rows: readonly ScheduleRow[], level: number): Set<number> {
  return new Set(
    level > 0 ? rows.filter((r) => r.hasChildren && r.level >= level).map((r) => r.uid) : [],
  );
}

/** أعمق مستوى في المخطط (لقائمة «حتى المستوى») */
export const deepestLevel = (rows: readonly ScheduleRow[]) =>
  rows.reduce((m, r) => Math.max(m, r.level), 0);

/**
 * الصفوف الظاهرة. بلا فلتر: الطي. مع بحث أو «الحرجة» أو «المتأخرة»: المطابق وآباؤه (ليبقى موضعه في الشجرة مفهوماً)،
 * ولا طيّ كي لا يختفي ما بُحث عنه.
 */
export function visibleScheduleRows(
  rows: readonly ScheduleRow[],
  f: ScheduleFilter,
): ScheduleRow[] {
  if (f.match || f.criticalOnly || f.lateOnly) {
    const byUid = new Map(rows.map((r) => [r.uid, r]));
    const keep = new Set<number>();
    for (const r of rows) {
      if (f.match && !f.match(r)) continue;
      if (f.criticalOnly && !r.task.isCritical) continue;
      if (f.lateOnly && r.state !== 'late') continue;
      for (
        let p: ScheduleRow | undefined = r;
        p && !keep.has(p.uid);
        p = p.parentUid == null ? undefined : byUid.get(p.parentUid)
      )
        keep.add(p.uid);
    }
    return rows.filter((r) => keep.has(r.uid));
  }
  const out: ScheduleRow[] = [];
  let hideBelow = Infinity; // مستوى أبٍ مطويّ: ما تحته مخفي حتى العودة إلى مستواه
  for (const r of rows) {
    if (r.level > hideBelow) continue;
    hideBelow = Infinity;
    out.push(r);
    if (r.hasChildren && f.collapsed.has(r.uid)) hideBelow = r.level;
  }
  return out;
}

/** مدى المحور: أبكر تاريخ إلى أبعده (المهام وخط الأساس وتاريخ الحالة) مع هامش، ويشمل اليوم إن كان قريباً */
export function scheduleAxis(
  rows: readonly ScheduleRow[],
  extra: readonly (number | null)[],
  today: number,
): AxisRange | null {
  let min = Infinity,
    max = -Infinity;
  const take = (d: number | null) => {
    if (d != null) {
      if (d < min) min = d;
      if (d > max) max = d;
    }
  };
  for (const r of rows) {
    take(r.start);
    take(r.end);
    take(r.baselineStart);
    take(r.baselineEnd);
  }
  extra.forEach(take);
  return min === Infinity ? null : axisAround(min, max, today);
}

/** مواضع الصفوف والأشرطة (والمعلم نقطة في منتصف يومه) */
export function placeScheduleRows(
  rows: readonly ScheduleRow[],
  range: AxisRange,
  width: number,
  dayW: number,
): PlacedScheduleRow[] {
  const xr = (day: number) => rightEdge(range, width, dayW, day);
  return rows.map((row, i) => {
    const y = HEAD_H + i * SCHEDULE_ROW_H;
    const out: PlacedScheduleRow = {
      ...row,
      y,
      cy: y + SCHEDULE_ROW_H / 2,
      right: 0,
      w: 0,
      fillW: 0,
      baseRight: 0,
      baseW: 0,
    };
    if (row.start != null) {
      if (row.task.isMilestone) out.right = xr(row.start) - dayW / 2;
      else {
        out.right = xr(row.start);
        out.w = Math.max(4, ((row.end ?? row.start) - row.start + 1) * dayW);
        out.fillW = (out.w * Math.max(0, Math.min(100, row.task.percentComplete))) / 100;
      }
    }
    if (row.baselineStart != null && row.baselineEnd != null) {
      out.baseRight = xr(row.baselineStart);
      out.baseW = Math.max(
        3,
        (Math.max(row.baselineEnd, row.baselineStart) - row.baselineStart + 1) * dayW,
      );
    }
    return out;
  });
}

/** البداية = الحافة اليمنى، والنهاية = اليسرى (المعلم نقطة واحدة) */
const startX = (r: PlacedScheduleRow) => r.right;
const finishX = (r: PlacedScheduleRow) => r.right - r.w;

/**
 * أسهم الارتباطات بين الصفوف الظاهرة: من نهاية السابقة (FS/FF) أو بدايتها (SS/SF) إلى بداية اللاحقة (FS/SS) أو نهايتها
 * (FF/SF). السهم يخرج أفقياً من شريطه ويدخل الشريط التالي من جهته (البداية من اليمين، والنهاية من اليسار)، وإن لم يتسع
 * الطريق المباشر يلتفّ بين الصفين. الحرج = السابقة واللاحقة حرجتان.
 */
export function scheduleLinks(placed: readonly PlacedScheduleRow[]): ScheduleLink[] {
  const byUid = new Map(placed.map((p) => [p.uid, p]));
  const links: ScheduleLink[] = [];
  for (const to of placed) {
    if (to.start == null) continue;
    for (const p of to.task.predecessors) {
      const from = byUid.get(p.uid);
      if (!from || from.start == null || from === to) continue;
      const fromStart = p.type === 2 || p.type === 3; // SF، SS
      const toStart = p.type === 1 || p.type === 3; // FS، SS
      const sx = fromStart ? startX(from) : finishX(from);
      const tx = toStart ? startX(to) : finishX(to);
      // الخروج: من البداية يميناً ومن النهاية يساراً؛ والدخول: إلى البداية من اليمين وإلى النهاية من اليسار
      const ex = sx + (fromStart ? LINK_GAP : -LINK_GAP);
      const nx = tx + (toStart ? LINK_GAP : -LINK_GAP);
      const direct = toStart ? ex >= nx : ex <= nx;
      const mid = to.cy > from.cy ? to.y : to.y + SCHEDULE_ROW_H;
      const d = direct
        ? `M${sx},${from.cy}H${ex}V${to.cy}H${tx}`
        : `M${sx},${from.cy}H${ex}V${mid}H${nx}V${to.cy}H${tx}`;
      links.push({
        key: `${from.uid}-${to.uid}-${p.type}`,
        from: from.uid,
        to: to.uid,
        d,
        critical: from.task.isCritical && to.task.isCritical,
      });
    }
  }
  return links;
}

/** أسماء الأب ثم الجد… لمسار المهمة في البطاقة */
export function ancestorsOf(row: ScheduleRow, byUid: ReadonlyMap<number, ScheduleRow>): string[] {
  const out: string[] = [];
  for (
    let p = row.parentUid == null ? undefined : byUid.get(row.parentUid);
    p;
    p = p.parentUid == null ? undefined : byUid.get(p.parentUid)
  )
    out.unshift(p.task.name);
  return out;
}

/** «5 أيام عمل» / «يوم عمل» / «نصف يوم» */
export function durationText(days: number): string {
  if (days <= 0) return 'معلم (بلا مدة)';
  if (days === 1) return 'يوم عمل واحد';
  if (days === 2) return 'يوما عمل';
  const n = Number.isInteger(days) ? days : Math.round(days * 10) / 10;
  return n > 2 && n <= 10 && Number.isInteger(n) ? `${n} أيام عمل` : `${n} يوم عمل`;
}

/** فترة الصف: يوم واحد أو من ← إلى */
export function scheduleDateText(r: Pick<ScheduleRow, 'start' | 'end'>): string {
  if (r.start == null) return 'بلا تاريخ';
  return r.end == null || r.end === r.start
    ? fmtDay(r.start)
    : `${fmtDay(r.start)} ← ${fmtDay(r.end)}`;
}

/** «متأخرة 3 أيام عن خط الأساس» / «أبكر بيومين» / «كما في خط الأساس» */
export function slipText(slip: number | null): string {
  if (slip == null) return '';
  if (slip === 0) return 'النهاية كما في خط الأساس';
  const n = Math.abs(slip);
  const unit = n === 1 ? 'يوم' : n === 2 ? 'يومين' : n <= 10 ? `${n} أيام` : `${n} يوماً`;
  return slip > 0 ? `النهاية متأخرة ${unit} عن خط الأساس` : `النهاية أبكر ${unit} من خط الأساس`;
}
