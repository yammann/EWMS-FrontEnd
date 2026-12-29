import { SupervisionTender } from '../data-access/supervision.models';
import { bidSample, tenderSample } from '../testing/tender-samples';
import { tenderNextStep } from './tender-next-step';

describe('tenderNextStep', () => {
  const next = (t: Partial<SupervisionTender>, now?: Date) =>
    tenderNextStep(tenderSample(t), now ?? new Date('2027-01-10T10:00:00'));

  it('says what a draft lacks before its approval', () => {
    const step = next({ approvalProblem: 'أضف معايير تقييم الوثائق', canEdit: true });
    expect(step.note).toContain('أضف معايير تقييم الوثائق');
    expect(step.action?.link).toBe('/supervision/tenders/5/edit');
  });

  it('offers approval and announcement to their holders, and names them to others', () => {
    expect(next({ canApprove: true }).action?.run).toBe('approve');
    expect(next({}).who).toContain('اعتماد طلبات التعاقد');
    expect(next({ status: 2, canAnnounce: true }).action?.run).toBe('announce');
    expect(next({ status: 2 }).who).toContain('الإعلان');
  });

  it('waits for the closing time, then asks to extend when no bid came', () => {
    const receiving = { status: 3, closesAt: '2027-01-15T12:00:00', canExtend: true };
    expect(next(receiving).title).toContain('2027/01/15 12:00');
    const after = new Date('2027-01-15T12:01:00');
    expect(next(receiving, after).action?.run).toBe('extend');
    expect(next({ ...receiving, bidsCount: 3 }, after).who).toContain('تقييم العروض');
    expect(next({ ...receiving, bidsCount: 3, canStartOpening: true }, after).action?.run).toBe(
      'open',
    );
  });

  it('goes from evaluating the bids, to the session paper, to its signatures', () => {
    const opening = { status: 4, validBidsCount: 1, canAddSession: 1 };
    const waiting = bidSample({ id: 22, sequence: 2, canEvaluateDocuments: true });
    const evaluated = bidSample({ status: 2 });
    expect(next({ ...opening, bids: [evaluated, waiting] }).action?.link).toBe(
      '/supervision/bids/22/evaluate',
    );
    expect(next({ ...opening, bids: [evaluated] }).action?.run).toBe('session');
    const paper = {
      documentId: 62,
      kind: 62,
      kindName: 'محضر جلسة فض',
      phase: 1,
      phaseName: 'الوثائق',
      number: 'TS-27-0001',
      documentDate: '2027-01-16T00:00:00',
      status: 2,
      statusName: 'بانتظار التواقيع',
    };
    const signing = next({ ...opening, canAddSession: null, bids: [evaluated], papers: [paper] });
    expect(signing.title).toContain('بانتظار التواقيع');
    expect(signing.action?.link).toBe('/supervision/tender-sessions/62');
  });

  it('asks for the prices of the finalists only, then for the financial paper', () => {
    const financial = { status: 7, canAddSession: 3 };
    const out = bidSample({ status: 3 });
    const waiting = bidSample({ id: 23, sequence: 3, status: 2, canEnterPrice: true });
    expect(next({ ...financial, bids: [out, waiting] }).action?.link).toBe(
      '/supervision/bids/23/prices',
    );
    const priced = bidSample({ status: 2, price: 900 });
    expect(next({ ...financial, bids: [out, priced] }).action?.run).toBe('session');
  });

  it('keeps the prices closed until the objections end', () => {
    const objection = { status: 6, objectionEndsOn: '2027-01-12T00:00:00' };
    expect(next(objection).title).toContain('2027/01/12');
    expect(next({ ...objection, pendingComplaintsCount: 2 }).note).toContain('2');
    expect(next({ ...objection, canOpenFinancial: true }).action?.run).toBe('financial');
  });
});
