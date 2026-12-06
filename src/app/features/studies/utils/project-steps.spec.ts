import { StudyApproval } from '../data-access/studies.models';
import { ownerLink } from './document-meta';
import { handoverRejection, handoverSigners, nextHandoverSigner, qualityReturnPending } from './project-steps';

const row = (over: Partial<StudyApproval>): StudyApproval => ({
  id: 1, signerRole: 8, signerRoleName: 'إدارة المشاريع', sortOrder: 1, decision: 1, decisionName: 'بانتظار',
  signerUserId: null, signerName: null, jobTitle: null, hasSignature: false, decidedAt: null, note: null, canDecide: false, ...over
});

describe('project steps after the execution schedule (2026-12-05)', () => {
  it('names the handover signers by track', () => {
    expect(handoverSigners(1)).toBe('إدارة المشاريع ثم رئيس الفرع');
    expect(handoverSigners(undefined)).toBe('إدارة المشاريع ثم رئيس الفرع');
    expect(handoverSigners(2)).toBe('التنسيق والارتباط ثم إدارة المشاريع ثم رئيس الفرع');
  });

  it('treats a quality return as pending only while no referral followed it', () => {
    const base = { qualityPhase: 1 as const, qualityReturnReason: 'نقص', qualityReferredAt: '2026-11-20T08:00:00' };
    expect(qualityReturnPending({ ...base, qualityReturnedAt: '2026-11-25T08:00:00' })).toBe(true);
    // أُعيد ثم أُحيل من جديد (ثم رُفض التسليم مثلاً): السبب القديم لا يُذكر
    expect(qualityReturnPending({ ...base, qualityReturnedAt: '2026-11-18T08:00:00' })).toBe(false);
    expect(qualityReturnPending({ ...base, qualityReturnedAt: '2026-11-25T08:00:00', qualityPhase: 2 as never })).toBe(false);
    expect(qualityReturnPending({ ...base, qualityReturnReason: null, qualityReturnedAt: null })).toBe(false);
  });

  it('finds the rejected handover row that sent the project back to the departments', () => {
    const rejected = row({ id: 2, decision: 4, decidedAt: '2026-12-06T09:00:00', note: 'نقص' });
    const project = { status: 1 as const, qualityPhase: 1 as const, qualityReferredAt: '2026-11-20T08:00:00', approvals: [row({ decision: 2, decidedAt: '2026-12-05T09:00:00' }), rejected] };
    expect(handoverRejection(project)).toBe(rejected);
    // أُحيل إلى الجودة بعد الرفض: لم يعد هو سبب الحالة
    expect(handoverRejection({ ...project, qualityReferredAt: '2026-12-07T08:00:00' })).toBeNull();
    // ما زال التسليم قيد التوقيع، أو لا سطور مرئية، أو مشروع مكتمل
    expect(handoverRejection({ ...project, qualityPhase: 5 as never })).toBeNull();
    expect(handoverRejection({ ...project, approvals: [] })).toBeNull();
    expect(handoverRejection({ ...project, status: 3 as never })).toBeNull();
  });

  it('points to the next pending handover signer, none after a rejection', () => {
    expect(nextHandoverSigner([row({ id: 2, sortOrder: 2 }), row({ id: 1, sortOrder: 1, decision: 2 })])?.id).toBe(2);
    expect(nextHandoverSigner([row({ id: 1, decision: 4 }), row({ id: 2, sortOrder: 2 })])).toBeNull();
    expect(nextHandoverSigner([])).toBeNull();
  });

  it('opens the handover page from a project row in «awaiting my signature»', () => {
    expect(ownerLink(5, 7)).toBe('/studies/projects/7/handover');
    expect(ownerLink(14, 3)).toBe('/studies/diwan/3');
    expect(ownerLink(2, 4)).toBe('/studies/assignments/4');
  });
});
