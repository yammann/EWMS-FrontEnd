import { SupervisionBid } from '../../data-access/supervision.models';
import { bidSample, bidScore, tenderSample } from '../../testing/tender-samples';
import { supervisionTest } from '../../testing/supervision-testing';
import { BidEvaluationPage } from './bid-evaluation-page';

const CHECKLIST = [
  { itemId: 1, text: 'سجل تجاري ساري', isAvailable: null, note: null },
  { itemId: 2, text: 'شهادة نقابة', isAvailable: true, note: 'مصدقة' },
];

describe('BidEvaluationPage', () => {
  function open(bid: Partial<SupervisionBid> = {}) {
    const t = supervisionTest({ id: 21 });
    const view = t.create(BidEvaluationPage);
    t.answer(
      'SupervisionBids/Get/21',
      bidSample({
        canEvaluateDocuments: true,
        guaranteeHeld: 500,
        scores: [bidScore(1, 60, { isMandatory: true }), bidScore(2, 40)],
        checklist: CHECKLIST,
        ...bid,
      }),
    );
    t.answer('SupervisionTenders/Get/5', tenderSample({ status: 4 }));
    view.fixture.detectChanges();
    const scores = (...values: (number | null)[]) =>
      view.c.form.controls.scores.controls.forEach((row, i) =>
        row.controls.score.setValue(values[i]),
      );
    const submit = () => {
      view.el.querySelector('form')!.dispatchEvent(new Event('submit'));
      view.fixture.detectChanges();
    };
    return { ...t, ...view, scores, submit };
  }

  it('needs every score, and sends the checked requirements only', () => {
    const { scores, submit, http, sent, text } = open();
    scores(50, null);
    submit();
    http.expectNone((r) => r.method === 'PUT');
    expect(text()).toContain('بلا علامة: 1');
    scores(50, 20);
    submit();
    expect(sent('PUT', 'SupervisionBids/EvaluateDocuments/21').request.body).toEqual({
      scores: [
        { criterionId: 1, score: 50, note: null },
        { criterionId: 2, score: 20, note: null },
      ],
      exclusionReason: null,
      answers: [{ itemId: 2, isAvailable: true, note: 'مصدقة' }],
      rowVersion: 'b1',
    });
  });

  it('refuses a score above the highest, and points at a mandatory zero', () => {
    const { scores, submit, http, text, fixture } = open();
    scores(70, 40);
    submit();
    http.expectNone((r) => r.method === 'PUT');
    expect(text()).toContain('من 0 إلى 60');
    scores(0, 40);
    fixture.detectChanges();
    expect(text()).toContain('شرط لازم بصفر: معيار 1');
  });

  it('lets the committee exclude a bid with a reason, without its scores', () => {
    const { c, submit, http, sent } = open();
    c.form.controls.excluded.setValue(true);
    submit();
    http.expectNone((r) => r.method === 'PUT');
    c.form.controls.exclusionReason.setValue('وثيقة مزورة');
    submit();
    expect(sent('PUT', 'SupervisionBids/EvaluateDocuments/21').request.body).toMatchObject({
      scores: [],
      exclusionReason: 'وثيقة مزورة',
    });
  });

  it('does not take a computed result for a decision of the committee', () => {
    const computed = open({
      status: 3,
      statusName: 'مستبعد',
      exclusionReason: 'علامته 30 أقل من حد النجاح 60',
      scores: [bidScore(1, 60, { score: 20 }), bidScore(2, 40, { score: 10 })],
    });
    expect(computed.c.form.controls.excluded.value).toBe(false);
    expect(computed.text()).toContain('نتيجته الآن: مستبعد');
  });

  it('warns that a missing guarantee excludes the bid whatever its score', () => {
    expect(open({ guaranteeHeld: 200 }).text()).toContain('ينقص تأمينه الأولي 300 $');
  });

  it('evaluates the technical envelope alone in its stage', () => {
    const { c, scores, submit, sent, text } = open({
      canEvaluateDocuments: false,
      canEvaluateTechnical: true,
      scores: [bidScore(1, 60, { score: 60 }), bidScore(3, 100, { phase: 2 })],
    });
    expect(text()).toContain('تقييم المغلف الفني');
    expect(c.criteria().map((x) => x.criterionId)).toEqual([3]);
    scores(80);
    submit();
    expect(sent('PUT', 'SupervisionBids/EvaluateTechnical/21').request.body).toMatchObject({
      scores: [{ criterionId: 3, score: 80 }],
      answers: null,
    });
  });
});
