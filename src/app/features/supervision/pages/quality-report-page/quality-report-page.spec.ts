import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { ConfirmService } from '@shared/ui/confirm.service';
import { qualityFixture } from '../../testing/quality-fixture';
import { supervisionTest } from '../../testing/supervision-testing';
import { QualityReportPage } from './quality-report-page';

describe('QualityReportPage', () => {
  function open(report = qualityFixture(), permissions?: string[]) {
    const t = supervisionTest({ id: 30, permissions });
    const view = t.create(QualityReportPage);
    t.answer('SupervisionLookups/Enums', {
      checkedReferences: [
        { value: 1, name: 'العقد وملحقاته' },
        { value: 2, name: 'المخططات والمواصفات' },
        { value: 4, name: 'جدول الكميات' },
      ],
    });
    t.answer('SupervisionQualityReports/Get/30', report);
    t.answer('SupervisionAttachments/ByOwner', [
      { id: 5, findingId: 90, fileName: 'a.jpg', caption: 'الشق', previewable: true },
    ]);
    view.fixture.detectChanges();
    return { ...t, ...view };
  }

  it('زيارة اللجنة ومراجعها وتقييمها، وملاحظاتها على العقد بصورها، ولجنتها', () => {
    const { text, el } = open();
    expect(text()).toContain('العقد وملحقاته، جدول الكميات');
    expect(text()).not.toContain('المخططات والمواصفات');
    expect(text()).toContain('معالجة التشقق');
    expect(el.querySelector('a[href="/supervision/findings/90"]')).not.toBeNull();
    expect(el.querySelector('app-finding-photos')!.textContent).toContain('الشق');
    expect(text()).toContain('لم يتابعها هذا التقرير');
    expect(text()).toContain('مهندسة الجودة');
    expect(el.querySelector('a[href="/supervision/quality-reports/30/edit"]')).not.toBeNull();
  });

  it('الموقّع الذي لا يرى الملاحظات والمشاريع يقرأ التقرير بلا روابط لا تُفتح له، ولا تعديل', () => {
    const { text, el } = open(qualityFixture({}, { canEdit: false }), ['SignSupervisionAsMember']);
    expect(text()).toContain('تشقق في جدار القبو');
    expect(el.querySelector('a[href="/supervision/findings/90"]')).toBeNull();
    expect(el.querySelector('a[href$="/edit"]')).toBeNull();
  });

  it('الحذف بتأكيد يعود إلى خطوات استلام العقد', async () => {
    const { c, sent } = open(qualityFixture({}, { canDelete: true }));
    vi.spyOn(TestBed.inject(ConfirmService), 'ask').mockResolvedValue(true);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    await c.page.remove(c.page.record()!);
    sent('DELETE', 'SupervisionQualityReports/Delete/30').flush({ message: '' });
    expect(navigate).toHaveBeenCalledWith(['/supervision/contracts', 12], {
      queryParams: { tab: 'acceptance' },
    });
  });
});
