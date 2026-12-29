import { awardSample } from '../../testing/tender-samples';
import { supervisionTest } from '../../testing/supervision-testing';
import { TenderAwardPage } from './tender-award-page';

describe('TenderAwardPage', () => {
  function open(award: object, permissions?: string[]) {
    const t = supervisionTest({ id: 63, permissions });
    const view = t.create(TenderAwardPage);
    t.answer('SupervisionTenderAwards/Get/63', award);
    view.fixture.detectChanges();
    return { ...t, ...view };
  }

  it('shows the award against the offer, and why the winner is not the recommended one', () => {
    const { text } = open(
      awardSample({ value: 750, isRecommended: false }, { summary: 'خبرة أوسع' }),
    );
    expect(text()).toContain('750 $');
    expect(text()).toContain('سعر العرض 800 $');
    expect(text()).toContain('غير الموصى به');
    expect(text()).toContain('خبرة أوسع');
  });

  it('opens for a signer who may not see the bids', () => {
    const { el, text } = open(awardSample(), ['SignSupervisionBranchHead']);
    expect(text()).toContain('شركة باء');
    expect(el.querySelector('a[href="/supervision/bids/2"]')).toBeNull();
  });
});
