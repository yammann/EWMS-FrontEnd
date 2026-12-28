import { paged, supervisionTest } from '../../testing/supervision-testing';
import { SupervisionApprovalsPage } from './approvals-page';

const ROW = {
  id: 7,
  capacity: 'المالية',
  isClearance: true,
  documentId: 45,
  documentKind: 42,
  documentKindName: 'الحصر الفعلي',
  documentNumber: 'PC0302-26-0001',
  documentDate: '2026-12-20T00:00:00',
  projectName: 'مدرسة',
  projectCode: 'S-1',
  contractId: 12,
  contractNumber: '15',
  contractorName: 'شركة البناء',
  waitingDays: 4,
};

describe('SupervisionApprovalsPage', () => {
  function open(rows: object[]) {
    const t = supervisionTest();
    const view = t.create(SupervisionApprovalsPage);
    t.answer('SupervisionApprovals/Pending', paged(rows));
    view.fixture.detectChanges();
    return view;
  }

  it('يفتح كل توقيع في صفحة نوع وثيقته، بصفته ومدة انتظاره', () => {
    const { el, text } = open([ROW, { ...ROW, id: 8, documentKind: 40, waitingDays: 0 }]);
    const links = [...el.querySelectorAll('a.btn')].map((a) => a.getAttribute('href'));
    expect(links).toEqual(['/supervision/quantities/45', '/supervision/documents/45']);
    expect(text()).toContain('المالية');
    expect(text()).toContain('4 أيام');
    expect(text()).toContain('اليوم');
    expect(el.querySelectorAll('.soon')).toHaveLength(1);
  });

  it('بلا ما ينتظر يقول ذلك', () => {
    expect(open([]).text()).toContain('لا وثيقة تنتظر توقيعك');
  });
});
