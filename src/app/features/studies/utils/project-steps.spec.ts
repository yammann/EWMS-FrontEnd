import { StudyApproval } from '../data-access/studies.models';
import { ownerLink, ownerQuery } from './document-meta';
import {
  handoverRejection,
  inVersion,
  isReopened,
  nextSigner,
  phaseLabel,
  qualityReturnPending,
  scheduleRejection,
  scheduleSigners,
  versionBadge,
} from './project-steps';

const row = (over: Partial<StudyApproval>): StudyApproval => ({
  id: 1,
  signerRole: 8,
  signerRoleName: 'إدارة المشاريع',
  sortOrder: 1,
  decision: 1,
  decisionName: 'بانتظار',
  signerUserId: null,
  signerName: null,
  jobTitle: null,
  hasSignature: false,
  decidedAt: null,
  note: null,
  canDecide: false,
  ...over,
});

describe('project versions (إعادة فتح المشروع المسلَّم)', () => {
  it('badges a reopened project only', () => {
    expect([isReopened({}), isReopened({ version: 1 }), isReopened({ version: 2 })]).toEqual([
      false,
      false,
      true,
    ]);
    expect(versionBadge({ version: 1, versionLabel: 'V1' })).toBeNull();
    expect(versionBadge({ version: 3, versionLabel: 'V3' })).toBe('V3');
    expect(versionBadge({ version: 2 })).toBe('V2');
  });

  it('counts a stage in its own version, never a document stage', () => {
    expect(inVersion({ linkedDocument: 0, projectVersion: 1 }, 2)).toBe(false);
    expect(inVersion({ linkedDocument: 0, projectVersion: 2 }, 2)).toBe(true);
    expect(inVersion({ linkedDocument: 1, projectVersion: 2 }, 2)).toBe(false);
    // خادم لا يرسل الإصدار: كل المراحل من الإصدار الأول
    expect(inVersion({ linkedDocument: 0 }, undefined)).toBe(true);
  });

  it('does not say a finished project awaits its handover', () => {
    const archived = {
      status: 1,
      qualityPhase: 5,
      qualityPhaseName: 'طُبعت المخططات وأُرشفت — بانتظار تأكيد التسليم',
    } as const;
    expect(phaseLabel(archived)).toBe(archived.qualityPhaseName);
    expect(phaseLabel({ ...archived, status: 3 })).toBe('سُلِّم المشروع');
    expect(phaseLabel({ ...archived, status: 3, version: 2 })).toBe('اكتمل الإصدار V2');
  });
});

describe('project steps after the execution schedule (2026-12-10)', () => {
  it('names the schedule signers by track', () => {
    expect(scheduleSigners(1)).toBe('إدارة التصميم ثم إدارة المشاريع ثم رئيس الفرع');
    expect(scheduleSigners(undefined)).toBe('إدارة التصميم ثم إدارة المشاريع ثم رئيس الفرع');
    expect(scheduleSigners(2)).toBe(
      'ضبط الجودة ثم التنسيق والارتباط ثم إدارة المشاريع ثم رئيس الفرع',
    );
  });

  it('treats a quality return as pending only while no referral followed it', () => {
    const base = {
      qualityPhase: 1 as const,
      qualityReturnReason: 'نقص',
      qualityReferredAt: '2026-11-20T08:00:00',
    };
    expect(qualityReturnPending({ ...base, qualityReturnedAt: '2026-11-25T08:00:00' })).toBe(true);
    // أُعيد ثم أُحيل من جديد (ثم رُفض التسليم مثلاً): السبب القديم لا يُذكر
    expect(qualityReturnPending({ ...base, qualityReturnedAt: '2026-11-18T08:00:00' })).toBe(false);
    expect(
      qualityReturnPending({
        ...base,
        qualityReturnedAt: '2026-11-25T08:00:00',
        qualityPhase: 2 as never,
      }),
    ).toBe(false);
    expect(
      qualityReturnPending({ ...base, qualityReturnReason: null, qualityReturnedAt: null }),
    ).toBe(false);
  });

  it('finds the rejected legacy handover row that sent the project back to the departments', () => {
    const rejected = row({ id: 2, decision: 4, decidedAt: '2026-12-06T09:00:00', note: 'نقص' });
    const project = {
      status: 1 as const,
      qualityPhase: 1 as const,
      qualityReferredAt: '2026-11-20T08:00:00',
      approvals: [row({ decision: 2, decidedAt: '2026-12-05T09:00:00' }), rejected],
    };
    expect(handoverRejection(project)).toBe(rejected);
    // أُحيل إلى الجودة بعد الرفض: لم يعد هو سبب الحالة
    expect(handoverRejection({ ...project, qualityReferredAt: '2026-12-07T08:00:00' })).toBeNull();
    // خطوة أخرى، أو لا سطور مرئية، أو مشروع مكتمل
    expect(handoverRejection({ ...project, qualityPhase: 5 as never })).toBeNull();
    expect(handoverRejection({ ...project, approvals: [] })).toBeNull();
    expect(handoverRejection({ ...project, status: 3 as never })).toBeNull();
  });

  it('reports a schedule return with its reason and the signer who rejected it', () => {
    const rejected = row({
      id: 3,
      signerRole: 6,
      signerRoleName: 'إدارة التصميم',
      decision: 4,
      decidedAt: '2026-12-10T09:00:00',
      signerName: 'سامر',
    });
    const project = {
      qualityPhase: 3 as const,
      qualityApprovedAt: '2026-12-08T08:00:00',
      scheduleReturnedAt: '2026-12-10T09:00:00',
      scheduleReturnReason: 'التواريخ ناقصة',
      scheduleApprovals: [rejected],
    };
    expect(scheduleRejection(project)).toEqual({
      reason: 'التواريخ ناقصة',
      at: '2026-12-10T09:00:00',
      signer: rejected,
    });
    // السبب وحده لمن لا يرى السطور
    expect(scheduleRejection({ ...project, scheduleApprovals: undefined })?.signer).toBeNull();
    // بعد إعادة التأكيد (الخطوة 4)، أو رفض أقدم من آخر اعتماد للجودة، أو بلا رفض
    expect(scheduleRejection({ ...project, qualityPhase: 4 as never })).toBeNull();
    expect(scheduleRejection({ ...project, qualityApprovedAt: '2026-12-11T08:00:00' })).toBeNull();
    expect(
      scheduleRejection({ ...project, scheduleReturnReason: null, scheduleReturnedAt: null }),
    ).toBeNull();
  });

  it('points to the next pending signer, none after a rejection', () => {
    expect(
      nextSigner([row({ id: 2, sortOrder: 2 }), row({ id: 1, sortOrder: 1, decision: 2 })])?.id,
    ).toBe(2);
    expect(nextSigner([row({ id: 1, decision: 4 }), row({ id: 2, sortOrder: 2 })])).toBeNull();
    expect(nextSigner([])).toBeNull();
  });

  it('opens the owner page of a row in «awaiting my signature»', () => {
    expect(ownerLink(5, 7)).toBe('/studies/projects/7/handover');
    expect(ownerLink(14, 3)).toBe('/studies/diwan/3');
    expect(ownerLink(2, 4)).toBe('/studies/assignments/4');
    // تواقيع الجدول الزمني لتنفيذ المشروع: تبويب المخطط في صفحة المشروع
    expect(ownerLink(15, 7)).toBe('/studies/projects/7');
    expect(ownerQuery(15)).toEqual({ tab: 'schedule' });
    expect(ownerQuery(5)).toBeNull();
  });
});
