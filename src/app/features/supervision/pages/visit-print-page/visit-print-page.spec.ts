import { supervisionTest } from '../../testing/supervision-testing';
import { visitFixture } from '../../testing/visit-fixture';
import { VisitPrintPage } from './visit-print-page';

describe('VisitPrintPage', () => {
  it('تُطبع بيانات العقد والملاحظات المفتوحة بمراجعها، وجداول الموقع فارغة', () => {
    const { create, answer } = supervisionTest({ id: 30 });
    const { fixture, el, text } = create(VisitPrintPage);
    const visit = visitFixture();
    answer('SupervisionVisits/Sheet/30', {
      document: visit.document,
      visitTypeName: 'دورية',
      plannedAt: visit.plannedAt,
      plannedAtHijri: '1448/07/16',
      previousVisitAt: null,
      ownerName: 'مديرية التربية',
      subOwnerName: null,
      executingBranchName: 'فرع دمشق',
      siteName: null,
      governorateName: 'دمشق',
      area: 'المزة',
      workTypeName: 'إنشاء',
      elapsedPercent: null,
      openFindings: visit.pendingFindings,
    });
    fixture.detectChanges();
    expect(text()).toContain('دمشق، المزة');
    expect(text()).toContain('عزل ناقص، السطح');
    expect(el.querySelectorAll('.checks tbody tr')).toHaveLength(8);
    expect(text()).toContain('مهندسة الإشراف');
  });
});
