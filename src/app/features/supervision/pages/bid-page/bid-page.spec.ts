import { SupervisionBid } from '../../data-access/supervision.models';
import { bidSample, tenderSample } from '../../testing/tender-samples';
import { paged, supervisionTest } from '../../testing/supervision-testing';
import { BidPage } from './bid-page';

describe('BidPage', () => {
  function open(bid: Partial<SupervisionBid>, query: Record<string, string> = {}) {
    const t = supervisionTest({ id: 21, query });
    const view = t.create(BidPage);
    t.answer('SupervisionBids/Get/21', bidSample(bid));
    t.answer('SupervisionTenders/Get/5', tenderSample({ status: 3 }));
    view.fixture.detectChanges();
    return { ...t, ...view };
  }

  it('shows the register line with its guarantee against what is required', () => {
    const { text, button } = open({ guaranteeHeld: 200, warnings: ['المقاول: سجله ينتهي'] });
    expect(text()).toContain('200 $');
    expect(text()).toContain('من 500 $ مطلوبة');
    expect(text()).toContain('المقاول: سجله ينتهي');
    expect(button('تسجيل انسحاب')).toBeUndefined();
  });

  it('records a withdrawal with its reason, then reads the bid again', () => {
    const { c, button, sent, answer, fixture, text } = open({ canWithdraw: true });
    button('تسجيل انسحاب')!.click();
    fixture.detectChanges();
    c.withdraw(c.page.record()!.bid, 'اعتذر كتابياً');
    const request = sent('PUT', 'SupervisionBids/Withdraw/21');
    expect(request.request.body).toEqual({
      withdraw: true,
      reason: 'اعتذر كتابياً',
      rowVersion: 'b1',
    });
    request.flush(bidSample());
    answer(
      'SupervisionBids/Get/21',
      bidSample({ status: 9, statusName: 'منسحب', exclusionReason: 'اعتذر كتابياً' }),
    );
    answer('SupervisionTenders/Get/5', tenderSample({ status: 3 }));
    fixture.detectChanges();
    expect(c.withdrawing()).toBe(false);
    expect(text()).toContain('السبب: اعتذر كتابياً');
  });

  it('adds an initial guarantee to the bid, starting from what is missing', () => {
    const { button, answer, sent, fixture, el } = open(
      { canAddGuarantee: true, guaranteeHeld: 200 },
      { tab: 'guarantees' },
    );
    answer('SupervisionGuarantees/GetAll', paged([]));
    fixture.detectChanges();
    button('إضافة تأمين')!.click();
    fixture.detectChanges();
    expect(el.querySelector<HTMLInputElement>('input[formcontrolname=amount]')!.value).toBe('300');
    const fill = (name: string, value: string) => {
      const input = el.querySelector<HTMLInputElement>(
        `[formcontrolname=${name}] input, input[formcontrolname=${name}]`,
      )!;
      input.value = value;
      input.dispatchEvent(new Event('input'));
      input.dispatchEvent(new Event('change'));
    };
    fill('bankName', 'التجاري');
    fill('issueDate', '2026-12-19');
    el.querySelector('app-guarantee-form-dialog form')!.dispatchEvent(new Event('submit'));
    expect(sent('POST', 'SupervisionGuarantees/Create').request.body).toMatchObject({
      contractId: null,
      bidId: 21,
      kind: 1,
      amount: 300,
      currency: 1,
    });
  });
});
