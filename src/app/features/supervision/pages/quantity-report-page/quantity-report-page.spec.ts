import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { ConfirmService } from '@shared/ui/confirm.service';
import { supervisionTest } from '../../testing/supervision-testing';
import { quantityFixture, surveyFixture } from '../../testing/report-fixtures';
import { QuantityReportPage } from './quantity-report-page';

describe('QuantityReportPage', () => {
  function open(report = quantityFixture()) {
    const t = supervisionTest({ id: 340 });
    const view = t.create(QuantityReportPage);
    t.answer('SupervisionQuantityReports/Get/340', report);
    view.fixture.detectChanges();
    return { ...t, ...view };
  }

  it('النسبة المكتوبة بجانب المحسوبة، والمسودة تقول إنها تقدير قبل الأرشفة', () => {
    const { text } = open();
    expect(text()).toContain('30%');
    expect(text()).toContain('26.5%');
    expect(text()).toContain('إن أُرشف الآن');
  });

  it('محضر مؤرشف بلا أزرار تعديل ولا حذف', () => {
    const { button, text } = open(
      quantityFixture({}, { status: 3, statusName: 'مؤرشفة', canEdit: false, canDelete: false }),
    );
    expect(button('استيراد من Excel')).toBeUndefined();
    expect(text()).not.toContain('تعديل الكميات');
    expect(text()).toContain('من البنود وأسعارها');
  });

  it('الحصر الفعلي بأعمدة ورقته ولجنته', () => {
    const { el, text } = open(surveyFixture());
    const heads = [...el.querySelectorAll('thead th')].map((th) => th.textContent);
    expect(heads).toContain('فريق المساحة');
    expect(heads).not.toContain('الإشراف');
    expect(text()).toContain('-8.5');
    expect(text()).toContain('مهندس المساحة');
    expect(text()).not.toContain('النسبة المكتوبة');
  });

  it('الحذف بعد تأكيد يعود إلى تبويب الكميات في العقد', async () => {
    const { c, sent } = open();
    vi.spyOn(TestBed.inject(ConfirmService), 'ask').mockResolvedValue(true);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    await c.remove(c.page.record()!);
    sent('DELETE', 'SupervisionQuantityReports/Delete/340').flush({ message: '' });
    expect(navigate).toHaveBeenCalledWith(['/supervision/contracts', 12], {
      queryParams: { tab: 'quantities' },
    });
  });
});
