import { StudyScheduleTask } from '../data-access/studies.models';
import { HEAD_H, toDay } from './gantt-layout';
import {
  SCHEDULE_ROW_H,
  ScheduleFilter,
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
} from './schedule-layout';

/** كل الأيام ثابتة: اليوم المفروض 2027-01-20 */
const TODAY = toDay('2027-01-20')!;
const d = (iso: string) => toDay(iso)!;

const task = (
  uid: number,
  level: number,
  over: Partial<StudyScheduleTask> = {},
): StudyScheduleTask => ({
  uid,
  id: uid,
  name: 'مهمة ' + uid,
  wbs: String(uid),
  outlineLevel: level,
  start: '2027-01-03T08:00:00',
  finish: '2027-01-07T17:00:00',
  actualStart: null,
  actualFinish: null,
  baselineStart: null,
  baselineFinish: null,
  durationDays: 5,
  percentComplete: 0,
  isSummary: false,
  isMilestone: false,
  isCritical: false,
  resources: null,
  notes: null,
  predecessors: [],
  ...over,
});

/** 1 ملخّص ← (2، 3 ملخّص ← 4)، ثم 5 معلم بمستوى 1 */
const tasks: StudyScheduleTask[] = [
  task(1, 1, {
    isSummary: true,
    finish: '2027-01-30T17:00:00',
    percentComplete: 40,
    isCritical: true,
  }),
  task(2, 2, {
    percentComplete: 100,
    isCritical: true,
    baselineStart: '2027-01-03T08:00:00',
    baselineFinish: '2027-01-05T17:00:00',
  }),
  task(3, 2, { isSummary: true, start: '2027-01-09T08:00:00', finish: '2027-01-30T17:00:00' }),
  task(4, 3, {
    start: '2027-01-09T08:00:00',
    finish: '2027-01-18T17:00:00',
    percentComplete: 30,
    resources: 'فريق الإنشاء',
    predecessors: [{ uid: 2, type: 1, typeName: 'FS', lagDays: 1 }],
  }),
  task(5, 1, {
    isMilestone: true,
    start: '2027-02-01T08:00:00',
    finish: '2027-02-01T08:00:00',
    durationDays: 0,
    predecessors: [{ uid: 4, type: 3, typeName: 'SS', lagDays: 0 }],
  }),
];
const none: ScheduleFilter = {
  collapsed: new Set(),
  match: null,
  criticalOnly: false,
  lateOnly: false,
};

describe('buildScheduleRows', () => {
  const rows = buildScheduleRows(tasks, TODAY);

  it('rebuilds the WBS tree from the outline levels', () => {
    expect(rows.map((r) => r.parentUid)).toEqual([null, 1, 1, 3, null]);
    expect(rows.map((r) => r.hasChildren)).toEqual([true, false, true, false, false]);
    expect(deepestLevel(rows)).toBe(3);
  });

  it('turns dates into days, puts a milestone on one day and computes state and baseline slip', () => {
    expect(rows[0].start).toBe(d('2027-01-03'));
    expect(rows[0].end).toBe(d('2027-01-30'));
    expect(rows[4].start).toBe(rows[4].end);
    expect(rows.map((r) => r.state)).toEqual(['active', 'done', 'todo', 'late', 'todo']);
    expect(rows[1].slip).toBe(2); // انتهت 7 والأساس 5
    expect(rows[0].slip).toBeNull();
  });

  it('measures lateness on the given day (the file status date), not on today', () => {
    // تاريخ حالة 2027-01-10 (قبل نهاية المهمة 4 في 18): لم تتأخر بعد ولو مضى موعدها اليوم
    expect(buildScheduleRows(tasks, d('2027-01-10')).map((r) => r.state)).toEqual([
      'active',
      'done',
      'todo',
      'active',
      'todo',
    ]);
  });
});

describe('visibleScheduleRows', () => {
  const rows = buildScheduleRows(tasks, TODAY);

  it('hides the children of a collapsed summary and comes back at its level', () => {
    expect(visibleScheduleRows(rows, none).map((r) => r.uid)).toEqual([1, 2, 3, 4, 5]);
    expect(
      visibleScheduleRows(rows, { ...none, collapsed: new Set([3]) }).map((r) => r.uid),
    ).toEqual([1, 2, 3, 5]);
    expect(
      visibleScheduleRows(rows, { ...none, collapsed: new Set([1]) }).map((r) => r.uid),
    ).toEqual([1, 5]);
  });

  it('collapses to a level', () => {
    expect([...collapseToLevel(rows, 1)]).toEqual([1, 3]);
    expect([...collapseToLevel(rows, 2)]).toEqual([3]);
    expect(collapseToLevel(rows, 0).size).toBe(0);
    expect(
      visibleScheduleRows(rows, { ...none, collapsed: collapseToLevel(rows, 2) }).map((r) => r.uid),
    ).toEqual([1, 2, 3, 5]);
  });

  it('keeps matches with their parents and ignores folding while filtering', () => {
    const match = (r: { task: StudyScheduleTask }) => (r.task.resources ?? '').includes('الإنشاء');
    expect(
      visibleScheduleRows(rows, { ...none, collapsed: new Set([1]), match }).map((r) => r.uid),
    ).toEqual([1, 3, 4]);
    expect(visibleScheduleRows(rows, { ...none, criticalOnly: true }).map((r) => r.uid)).toEqual([
      1, 2,
    ]);
    expect(visibleScheduleRows(rows, { ...none, lateOnly: true }).map((r) => r.uid)).toEqual([
      1, 3, 4,
    ]);
    expect(visibleScheduleRows(rows, { ...none, match: () => false })).toEqual([]);
  });
});

describe('placement and links', () => {
  const rows = buildScheduleRows(tasks, TODAY);
  const range = scheduleAxis(rows, [null], TODAY)!;
  const dayW = 10;
  const W = range.span * dayW;
  const placed = placeScheduleRows(rows, range, W, dayW);

  it('spans every task and the baseline with a margin', () => {
    expect(range.min).toBe(d('2027-01-03') - 3);
    expect(range.max).toBe(d('2027-02-01') + 3);
    expect(scheduleAxis([], [null], TODAY)).toBeNull();
  });

  it('places bars right to left with the progress fill and the baseline under them', () => {
    const t2 = placed[1];
    expect(t2.y).toBe(HEAD_H + SCHEDULE_ROW_H);
    expect(t2.right).toBe(W - (d('2027-01-03') - range.min) * dayW);
    expect(t2.w).toBe(5 * dayW);
    expect(t2.fillW).toBe(t2.w);
    expect(t2.baseW).toBe(3 * dayW);
    const t4 = placed[3];
    expect(t4.fillW).toBeCloseTo(t4.w * 0.3);
    expect(placed[4].w).toBe(0); // معلم
  });

  it('draws finish-to-start from the end of the first bar into the start of the next, and start-to-start from starts', () => {
    const links = scheduleLinks(placed);
    expect(links.map((l) => l.key)).toEqual(['2-4-1', '4-5-3']);
    const [fs, ss] = links;
    const t2 = placed[1],
      t4 = placed[3],
      m5 = placed[4];
    expect(fs.d.startsWith(`M${t2.right - t2.w},${t2.cy}`)).toBe(true);
    expect(fs.d.endsWith(`H${t4.right}`)).toBe(true);
    // يومان فقط بين نهاية 2 وبداية 4: لا يتسع الطريق المباشر فيلتفّ بين الصفين ليدخل البداية من اليمين
    expect(fs.d.split('V')).toHaveLength(3);
    expect(fs.critical).toBe(false);
    // المعلم بعد بداية 4 بكثير: يخرج يميناً من بدايتها ثم ينزل ويدخل المعلم من اليمين مباشرة
    expect(ss.d.startsWith(`M${t4.right},${t4.cy}`)).toBe(true);
    expect(ss.d.endsWith(`H${m5.right}`)).toBe(true);
    expect(ss.d.split('V')).toHaveLength(2);
    // سهم لسابقة غير ظاهرة لا يُرسم
    expect(scheduleLinks(placed.filter((p) => p.uid !== 2)).map((l) => l.key)).toEqual(['4-5-3']);
  });
});

describe('texts', () => {
  it('describes durations, periods and baseline slips in Arabic', () => {
    expect(durationText(0)).toBe('معلم (بلا مدة)');
    expect(durationText(1)).toBe('يوم عمل واحد');
    expect(durationText(5)).toBe('5 أيام عمل');
    expect(durationText(12.5)).toBe('12.5 يوم عمل');
    expect(scheduleDateText({ start: null, end: null })).toBe('بلا تاريخ');
    expect(scheduleDateText({ start: d('2027-01-03'), end: d('2027-01-03') })).not.toContain('←');
    expect(slipText(null)).toBe('');
    expect(slipText(0)).toBe('النهاية كما في خط الأساس');
    expect(slipText(3)).toBe('النهاية متأخرة 3 أيام عن خط الأساس');
    expect(slipText(-2)).toBe('النهاية أبكر يومين من خط الأساس');
  });
});
