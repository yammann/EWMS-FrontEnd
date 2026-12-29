import { SupervisionTender } from '../data-access/supervision.models';
import { tenderSample } from '../testing/tender-samples';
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
    expect(next({ ...receiving, bidsCount: 3 }, after).title).toBe('ابدأ فتح العروض');
  });
});
