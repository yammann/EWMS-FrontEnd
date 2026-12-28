import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { evaluationAxes, evaluationFixture } from '../../testing/evaluation-fixture';
import { supervisionTest } from '../../testing/supervision-testing';
import { EvaluationFormPage } from './evaluation-form-page';

const ENUMS = {
  evaluationRecommendation: [
    { value: 1, name: 'الاستمرار' },
    { value: 4, name: 'إيقاف التعاقد' },
  ],
};

describe('EvaluationFormPage', () => {
  function open(options: { id?: number; query?: Record<string, string> }) {
    const t = supervisionTest(options);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const view = t.create(EvaluationFormPage);
    t.answer('SupervisionLookups/Enums', ENUMS);
    if (options.id)
      t.answer(
        `SupervisionEvaluations/Get/${options.id}`,
        evaluationFixture({}, { canEdit: true }),
      );
    else t.answer('SupervisionEvaluations/Criteria', evaluationAxes());
    view.fixture.detectChanges();
    const mark = (id: number, score: number) => {
      view.el.querySelectorAll<HTMLInputElement>(`input[name="score-${id}"]`)[score - 1].click();
      view.fixture.detectChanges();
    };
    return { ...t, ...view, mark, navigate };
  }

  it('عدّاد البنود، ثم المجموع والنسبة حين تكتمل', () => {
    const { text, mark, answer, fixture, button, el } = open({ id: 0, query: { contract: '12' } });
    answer('SupervisionAcceptances/Progress/12', {
      contract: evaluationFixture().document.contract,
      openFindings: 0,
      steps: [],
    });
    fixture.detectChanges();
    expect(text()).toContain('شركة البناء');
    expect(text()).toContain('قُيِّم 0 من 3');
    mark(1, 4);
    mark(3, 5);
    expect(text()).toContain('قُيِّم 2 من 3');
    button('إلى البند التالي بلا علامة')!.click();
    expect(document.activeElement).toBe(el.querySelector('input[name="score-2"]'));
    mark(2, 3);
    expect(text()).toContain('المجموع 12، والنسبة 80');
  });

  it('تُحفظ ناقصة بما قُيِّم وحده، والتوصية إلزامية', () => {
    const t = open({ id: 0, query: { contract: '12' } });
    t.answer('SupervisionAcceptances/Progress/12', {
      contract: evaluationFixture().document.contract,
      openFindings: 0,
      steps: [],
    });
    t.mark(2, 5);
    t.c.form.patchValue({ documentDate: '2026-12-20' });
    t.c.save();
    t.fixture.detectChanges();
    t.http.expectNone((r) => r.method === 'POST');
    expect(t.text()).toContain('اختر التوصية');
    t.c.form.patchValue({ recommendation: 4 });
    t.c.save();
    const request = t.sent('POST', 'SupervisionEvaluations/Create');
    expect(request.request.body).toMatchObject({
      contractId: 12,
      recommendation: 4,
      scores: [{ criterionId: 2, score: 5 }],
    });
    request.flush(evaluationFixture());
    expect(t.navigate).toHaveBeenCalledWith(['/supervision/evaluations', 24]);
    expect(t.c.form.dirty).toBe(false);
  });

  it('التعديل يبدأ من العلامات المحفوظة ويرسلها كاملة', () => {
    const { text, mark, c, sent } = open({ id: 24 });
    expect(text()).toContain('قُيِّم 2 من 3');
    mark(1, 2);
    c.save();
    expect(sent('PUT', 'SupervisionEvaluations/Update/24').request.body).toMatchObject({
      siteEngineerName: 'مهندس الموقع',
      scores: [
        { criterionId: 1, score: 2 },
        { criterionId: 2, score: 5 },
      ],
      rowVersion: 'v1',
    });
  });
});
