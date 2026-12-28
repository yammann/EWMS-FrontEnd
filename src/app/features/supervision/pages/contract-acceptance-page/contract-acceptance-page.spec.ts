import { progressFixture } from '../../testing/progress-fixture';
import { supervisionTest } from '../../testing/supervision-testing';
import { ContractAcceptancePage } from './contract-acceptance-page';

describe('ContractAcceptancePage', () => {
  it('خطوات العقد وعنوانه لمن لا يرى العقود، بلا رابط إلى صفحته', () => {
    const t = supervisionTest({ id: 12, permissions: ['ViewSupervisionPriceMatches'] });
    const { fixture, text, el } = t.create(ContractAcceptancePage);
    t.answer('SupervisionAcceptances/Progress/12', progressFixture());
    fixture.detectChanges();
    expect(text()).toContain('الأعمال المدنية');
    expect(text()).toContain('شركة البناء');
    expect(el.querySelectorAll('app-acceptance-steps .steps > li')).toHaveLength(12);
    expect(el.querySelector('a[href^="/supervision/contracts/"]')).toBeNull();
  });
});
