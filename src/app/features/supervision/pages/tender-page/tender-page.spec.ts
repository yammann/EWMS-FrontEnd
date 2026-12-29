import { SupervisionTender } from '../../data-access/supervision.models';
import { criterion, tenderSample } from '../../testing/tender-samples';
import { supervisionTest } from '../../testing/supervision-testing';
import { TenderPage } from './tender-page';

describe('TenderPage', () => {
  function open(
    tender: Partial<SupervisionTender>,
    options: Parameters<typeof supervisionTest>[0] = {},
  ) {
    const t = supervisionTest({ id: 5, ...options });
    const view = t.create(TenderPage);
    t.answer('SupervisionTenders/Get/5', tenderSample(tender));
    view.fixture.detectChanges();
    return { ...t, ...view };
  }

  it('shows the request with its warnings and the actions the server allows', () => {
    const { el, text, button } = open({
      canEdit: true,
      canDelete: true,
      warnings: ['لا تأمين أولي مطلوب مع العروض'],
      attempt: 2,
      previousTenderId: 3,
      previousTenderNumber: 'TN-26-0003',
    });
    expect(text()).toContain('لا تأمين أولي مطلوب');
    expect(text()).toContain('الطرح رقم 2');
    expect(el.querySelector('a[href="/supervision/tenders/5/edit"]')).toBeTruthy();
    expect(button('حذف')).toBeTruthy();
  });

  it('has no criteria tab for a direct purchase', () => {
    expect(open({ path: 1 }).c.tabs()).not.toContainEqual(
      expect.objectContaining({ id: 'criteria' }),
    );
  });

  it('sums the criteria of each stage', () => {
    const { text } = open(
      {
        path: 3,
        technicalPassScore: 70,
        technicalWeightPercent: 60,
        criteria: [
          criterion(1, 'سجل', 60, true),
          criterion(1, 'خبرة', 40),
          criterion(2, 'منهجية', 100),
        ],
      },
      { query: { tab: 'criteria' } },
    );
    expect(text()).toContain('حد النجاح 60 من 100');
    expect(text()).toContain('حد النجاح 70 من 100');
    expect(text()).toContain('60% للعلامة الفنية');
  });
});
