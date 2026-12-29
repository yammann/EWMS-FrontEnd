import { Box } from '@core/utils/geo';

/**
 * تخطيط نقاط الخريطة على الشاشة:
 * 1) النقاط المتطابقة تقريباً تُوزَّع على دائرة صغيرة حول موقعها حتى تظهر كلها ويمكن النقر عليها.
 * 2) كل اسم يأخذ أول مكان حرّ حول نقطته (فوق، تحت، جانبَيها…) دون أن يغطي اسماً أو نقطة أخرى؛
 *    وما لا يجد مكاناً يُخفى (يبقى في التلميح عند المرور).
 * الأبعاد بالبكسل على الشاشة، وتُحوَّل إلى وحدات الرسم بـ z (وحدات لكل بكسل).
 */
export interface LayoutPoint {
  x: number;
  y: number;
  /** نصف قطر النقطة بالبكسل */
  r: number;
  label: string;
  selected?: boolean;
}

export interface PlacedLayout {
  /** موضع النقطة المعروض (قد يُزاح قليلاً عن موقعها الحقيقي) */
  x: number;
  y: number;
  moved: boolean;
  /** مركز الاسم (null = لا مكان له) */
  labelAt: { x: number; y: number } | null;
}

export interface LayoutOptions {
  /** عرض النص بالبكسل */
  measure: (text: string) => number;
  showLabels: boolean;
  /** المنطقة الظاهرة بوحدات الرسم — الاسم الخارج عنها لا يُعرض */
  bounds?: Box;
}

/** ارتفاع سطر الاسم وفراغه عن النقطة (بكسل) */
export const LABEL_FONT_PX = 12;
const LABEL_H = 15;
const LABEL_GAP = 4;
/** نقطتان أقرب من هذا (بكسل) تُعدّان في المكان نفسه */
const SAME_SPOT_PX = 14;
/** المسافة بين النقاط الموزَّعة على الدائرة (بكسل) */
const SPREAD_STEP_PX = 20;

interface Rect {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

const overlaps = (a: Rect, b: Rect) => a.x1 < b.x2 && b.x1 < a.x2 && a.y1 < b.y2 && b.y1 < a.y2;

export function layoutPoints(
  points: LayoutPoint[],
  z: number,
  opts: LayoutOptions,
): PlacedLayout[] {
  const placed: PlacedLayout[] = points.map((p) => ({
    x: p.x,
    y: p.y,
    moved: false,
    labelAt: null,
  }));

  // ─── 1) تفريق النقاط المتطابقة ───
  const groups: number[][] = [];
  points.forEach((p, i) => {
    const g = groups.find((members) => {
      const a = points[members[0]];
      return Math.hypot(a.x - p.x, a.y - p.y) < SAME_SPOT_PX * z;
    });
    if (g) g.push(i);
    else groups.push([i]);
  });
  for (const g of groups) {
    if (g.length < 2) continue;
    const cx = g.reduce((s, i) => s + points[i].x, 0) / g.length;
    const cy = g.reduce((s, i) => s + points[i].y, 0) / g.length;
    const radius = Math.max(12, (g.length * SPREAD_STEP_PX) / (2 * Math.PI)) * z;
    g.forEach((i, k) => {
      const a = -Math.PI / 2 + (2 * Math.PI * k) / g.length;
      placed[i] = {
        x: cx + radius * Math.cos(a),
        y: cy + radius * Math.sin(a),
        moved: true,
        labelAt: null,
      };
    });
  }

  if (!opts.showLabels) return placed;

  // ─── 2) وضع الأسماء ───
  const pad = 2 * z;
  const taken: Rect[] = placed.map((p, i) => {
    const r = points[i].r * z;
    return { x1: p.x - r, y1: p.y - r, x2: p.x + r, y2: p.y + r };
  });
  const b = opts.bounds;
  const inside = (rect: Rect) =>
    !b || (rect.x1 >= b.x && rect.y1 >= b.y && rect.x2 <= b.x + b.w && rect.y2 <= b.y + b.h);

  // المحددة أولاً، ثم بترتيبها الأصلي
  const order = points
    .map((_, i) => i)
    .sort((a, c) => Number(!!points[c].selected) - Number(!!points[a].selected) || a - c);

  for (const i of order) {
    const text = points[i].label.trim();
    if (!text) continue;
    const w = (opts.measure(text) + 6) * z;
    const h = LABEL_H * z;
    const r = (points[i].r + LABEL_GAP) * z;
    const { x, y } = placed[i];
    const candidates: [number, number][] = [
      [x, y - r - h / 2], // فوق
      [x, y + r + h / 2], // تحت
      [x + r + w / 2, y], // يمين
      [x - r - w / 2, y], // يسار
      [x + r * 0.7 + w / 2, y - r * 0.7 - h / 2], // أعلى اليمين
      [x - r * 0.7 - w / 2, y - r * 0.7 - h / 2], // أعلى اليسار
      [x + r * 0.7 + w / 2, y + r * 0.7 + h / 2], // أسفل اليمين
      [x - r * 0.7 - w / 2, y + r * 0.7 + h / 2], // أسفل اليسار
    ];
    for (const [lx, ly] of candidates) {
      const rect = { x1: lx - w / 2, y1: ly - h / 2, x2: lx + w / 2, y2: ly + h / 2 };
      const padded = { x1: rect.x1 - pad, y1: rect.y1 - pad, x2: rect.x2 + pad, y2: rect.y2 + pad };
      if (!inside(rect) || taken.some((t) => overlaps(padded, t))) continue;
      placed[i].labelAt = { x: lx, y: ly };
      taken.push(rect);
      break;
    }
  }
  return placed;
}
