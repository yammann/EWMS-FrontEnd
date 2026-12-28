import {
  SupervisionEvaluation,
  SupervisionEvaluationAxis,
} from '../data-access/supervision.models';
import { acceptanceFixture } from './acceptance-fixture';

/** محوران بثلاثة بنود من بطاقتهم */
export const evaluationAxes = (
  ...scores: (number | null | undefined)[]
): SupervisionEvaluationAxis[] => {
  const x = (id: number, text: string) => ({ id, text, score: scores[id - 1] ?? null });
  const axis = (number: number, title: string, criteria: ReturnType<typeof x>[]) => ({
    number,
    title,
    criteria,
    total: criteria.reduce((sum, c) => sum + (c.score ?? 0), 0),
    maxTotal: criteria.length * 5,
  });
  return [
    axis(1, 'جودة التنفيذ الفني', [
      x(1, 'الالتزام بالمخططات / المواصفات الفنية'),
      x(2, 'جودة التشطيبات / دقة التنفيذ'),
    ]),
    axis(2, 'الملاءة المالية', [x(3, 'القدرة على تمويل الأعمال دون تعثر')]),
  ];
};

/** بطاقة ناقصة: بند من ثلاثة بلا علامة */
export const evaluationFixture = (over: object = {}, document: object = {}) =>
  ({
    document: {
      ...acceptanceFixture().document,
      id: 24,
      kind: 24,
      kindName: 'بطاقة تقييم المقاول',
      paperCode: 'EV',
      number: 'EV-26-0001',
      members: [],
      ...document,
    },
    siteEngineerName: 'مهندس الموقع',
    supervisingEngineerName: null,
    recommendation: 1,
    recommendationName: 'الاستمرار',
    criteriaCount: 3,
    scoredCount: 2,
    total: 9,
    maxTotal: 15,
    percent: null,
    grade: null,
    gradeName: null,
    axes: evaluationAxes(4, 5),
    ...over,
  }) as unknown as SupervisionEvaluation;
