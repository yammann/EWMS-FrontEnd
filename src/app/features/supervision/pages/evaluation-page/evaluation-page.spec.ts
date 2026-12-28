import { evaluationAxes, evaluationFixture } from '../../testing/evaluation-fixture';
import { supervisionTest } from '../../testing/supervision-testing';
import { EvaluationPage } from './evaluation-page';

describe('EvaluationPage', () => {
  function open(record = evaluationFixture()) {
    const t = supervisionTest({ id: 24 });
    const view = t.create(EvaluationPage);
    t.answer('SupervisionEvaluations/Get/24', record);
    view.fixture.detectChanges();
    return view;
  }

  it('الناقصة بلا تصنيف، والبند بلا علامة ظاهر، وتعديلها في صفحتها', () => {
    const { text, el } = open();
    expect(text()).toContain('بعد تقييم كل البنود');
    expect(text()).toContain('قُيِّم 2 من 3');
    expect(text()).toContain('لم يُقيَّم');
    expect(el.querySelector('a[href="/supervision/evaluations/24/edit"]')).not.toBeNull();
  });

  it('المكتملة بتصنيفها ونسبتها', () => {
    const done = { percent: 86.67, gradeName: 'جيد جداً', scoredCount: 3, total: 13 };
    const { text } = open(evaluationFixture({ ...done, axes: evaluationAxes(4, 5, 4) }));
    expect(text()).toContain('جيد جداً86.67');
    expect(text()).toContain('الملاءة المالية 4 من 5');
    expect(text()).not.toContain('لم يُقيَّم');
  });
});
