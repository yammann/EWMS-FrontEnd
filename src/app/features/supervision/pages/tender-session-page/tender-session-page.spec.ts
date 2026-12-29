import { bidSample, sessionSample } from '../../testing/tender-samples';
import { supervisionTest } from '../../testing/supervision-testing';
import { TenderSessionPage } from './tender-session-page';

describe('TenderSessionPage', () => {
  function open(session: object, permissions?: string[]) {
    const t = supervisionTest({ id: 62, permissions });
    const view = t.create(TenderSessionPage);
    t.answer('SupervisionTenderSessions/Get/62', session);
    view.fixture.detectChanges();
    return { ...t, ...view };
  }

  it('shows what the committee declared and the results it signs', () => {
    const { text } = open(
      sessionSample({
        noKinship: false,
        bids: [
          bidSample({ status: 2, statusName: 'مؤهل', docsScore: 80 }),
          bidSample({
            id: 22,
            contractorName: 'شركة الطرق',
            status: 3,
            statusName: 'مستبعد',
            docsScore: 40,
            exclusionReason: 'علامته 40 أقل من حد النجاح 60',
          }),
        ],
      }),
    );
    expect(text()).toContain('لا قرابة بين أعضاء اللجنة والعارضينلم تقرّ به');
    expect(text()).toContain('شركة الطرق');
    expect(text()).toContain('علامته 40 أقل');
    expect(text()).not.toContain('توصي اللجنة');
  });

  it('opens for a signer who may not see tenders, without links to them', () => {
    const { el, text } = open(sessionSample({ bids: [bidSample()] }), [
      'SignSupervisionBranchHead',
    ]);
    expect(text()).toContain('شركة البناء');
    expect(el.querySelector('a[href^="/supervision/bids"]')).toBeNull();
    expect(el.querySelector('a[href^="/supervision/tenders"]')).toBeNull();
  });

  it('says the committee recommends declaring the tender failed', () => {
    const { text } = open(
      sessionSample({ phase: 3, phaseName: 'المالي' }, { summary: 'عرض وحيد مرتفع' }),
    );
    expect(text()).toContain('إعلان فشل العملية');
  });
});
