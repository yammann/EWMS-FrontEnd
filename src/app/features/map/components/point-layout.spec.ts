import { LayoutPoint, layoutPoints } from './point-layout';

const measure = (t: string) => t.length * 7;
const pt = (
  x: number,
  y: number,
  label: string,
  extra: Partial<LayoutPoint> = {},
): LayoutPoint => ({
  x,
  y,
  r: 7.5,
  label,
  ...extra,
});
type Rect = { x1: number; y1: number; x2: number; y2: number };
const labelRect = (at: { x: number; y: number }, label: string): Rect => {
  const w = measure(label) + 6;
  return { x1: at.x - w / 2, y1: at.y - 7.5, x2: at.x + w / 2, y2: at.y + 7.5 };
};
const overlaps = (a: Rect, b: Rect) => a.x1 < b.x2 && b.x1 < a.x2 && a.y1 < b.y2 && b.y1 < a.y2;

describe('layoutPoints (map labels)', () => {
  it('keeps a lone point in place with its label above it', () => {
    const [p] = layoutPoints([pt(100, 100, 'موقع')], 1, { measure, showLabels: true });
    expect(p).toEqual(expect.objectContaining({ x: 100, y: 100, moved: false }));
    expect(p.labelAt!.x).toBe(100);
    expect(p.labelAt!.y).toBeLessThan(100);
  });

  it('spreads points at the same spot so none hides another', () => {
    const res = layoutPoints([pt(200, 200, 'أ'), pt(201, 200, 'ب'), pt(200, 201, 'ج')], 1, {
      measure,
      showLabels: false,
    });
    expect(res.every((p) => p.moved)).toBe(true);
    for (let i = 0; i < res.length; i++)
      for (let j = i + 1; j < res.length; j++)
        expect(Math.hypot(res[i].x - res[j].x, res[i].y - res[j].y)).toBeGreaterThanOrEqual(15);
    expect(res.every((p) => p.labelAt === null)).toBe(true);
  });

  it('never lets two labels overlap, and hides one that finds no room', () => {
    const labels = [
      'مكتب الإشراف — حماة',
      'المبنى الإداري — حماة',
      'موقع مركز البحوث الزراعية — حماة',
    ];
    const res = layoutPoints(
      [pt(300, 300, labels[0]), pt(302, 303, labels[1]), pt(306, 290, labels[2])],
      1,
      {
        measure,
        showLabels: true,
      },
    );
    const rects = res.flatMap((p, i) => (p.labelAt ? [labelRect(p.labelAt, labels[i])] : []));
    expect(rects.length).toBeGreaterThan(0);
    for (let i = 0; i < rects.length; i++)
      for (let j = i + 1; j < rects.length; j++) expect(overlaps(rects[i], rects[j])).toBe(false);

    const crowded = layoutPoints(
      Array.from({ length: 12 }, (_, i) =>
        pt(500 + (i % 4) * 16, 500 + Math.floor(i / 4) * 16, 'اسم طويل جداً للموقع ' + i),
      ),
      1,
      { measure, showLabels: true },
    );
    expect(crowded.some((p) => p.labelAt === null)).toBe(true);
  });

  it('gives the selected point first pick and respects the visible bounds', () => {
    // نقطتان متجاورتان أفقياً يتنافس اسماهما على المكان فوقهما
    const res = layoutPoints(
      [pt(100, 100, 'اسم عادي 1'), pt(130, 100, 'اسم محدد 2', { selected: true })],
      1,
      {
        measure,
        showLabels: true,
      },
    );
    expect(res[1].labelAt).toEqual({ x: 130, y: expect.any(Number) });
    expect(res[1].labelAt!.y).toBeLessThan(100); // المحدد أخذ المكان فوقه
    expect(res[0].labelAt?.y === res[1].labelAt!.y && res[0].labelAt?.x === 100).toBe(false);

    const [edge] = layoutPoints([pt(50, 5, 'قرب الحافة')], 1, {
      measure,
      showLabels: true,
      bounds: { x: 0, y: 0, w: 400, h: 400 },
    });
    expect(edge.labelAt!.y).toBeGreaterThan(5); // لا مكان فوقه داخل الإطار فنزل تحته
  });
});
