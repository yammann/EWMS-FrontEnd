import { penaltyFixture } from '../../testing/penalty-fixture';
import { supervisionTest } from '../../testing/supervision-testing';
import { PenaltyPage } from './penalty-page';

describe('PenaltyPage', () => {
  function open(permissions?: string[], document: object = {}) {
    const t = supervisionTest({ id: 23, permissions });
    const view = t.create(PenaltyPage);
    t.answer('SupervisionPenalties/Get/23', penaltyFixture({}, document));
    view.fixture.detectChanges();
    return { ...t, ...view };
  }

  it('الحساب كاملاً، وتعديله من نافذته', () => {
    const { text, button, el, fixture } = open();
    expect(text()).toContain('الأيام التقويمية');
    expect(text()).toContain('بلغت السقف');
    expect(text()).toContain('مبلغ الغرامة22,000');
    button('تعديل')!.click();
    fixture.detectChanges();
    expect(el.querySelector('app-penalty-form-dialog')).not.toBeNull();
  });

  it('كتاب أُرسل للتوقيع لا يُعدَّل', () => {
    expect(open([], { canEdit: false, status: 2 }).button('تعديل')).toBeUndefined();
  });
});
