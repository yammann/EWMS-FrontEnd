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

  it('returns an approved request to draft with a reason, then shows the new state', () => {
    const { c, button, sent, text, fixture } = open({
      status: 2,
      statusName: 'معتمد',
      canReturnToDraft: true,
    });
    button('إعادة إلى مسودة')!.click();
    fixture.detectChanges();
    c.withReason('ReturnToDraft', 'خطأ في الكمية');
    const request = sent('PUT', 'SupervisionTenders/ReturnToDraft/5');
    expect(request.request.body).toEqual({ reason: 'خطأ في الكمية', rowVersion: 'r1' });
    request.flush(tenderSample({ statusName: 'عادت مسودة', rowVersion: 'r2' }));
    fixture.detectChanges();
    expect(text()).toContain('عادت مسودة');
    expect(c.asking()).toBeNull();
  });

  it('tells who may not see it that a secret price is set, without its value', () => {
    const hidden = open({ hasSecretValue: true });
    expect(hidden.text()).toContain('مسجَّل');
    expect(hidden.button('السعر السري')).toBeUndefined();
  });

  it('clears the secret price when its field is emptied', () => {
    const { c, button, sent, fixture } = open({
      hasSecretValue: true,
      secretValue: 1200,
      canSetSecretValue: true,
    });
    button('السعر السري')!.click();
    fixture.detectChanges();
    expect(c.dialog()).toBe('secret');
    const input = document.querySelector<HTMLInputElement>('input[formcontrolname=value]')!;
    expect(input.value).toBe('1200');
    input.value = '';
    input.dispatchEvent(new Event('input'));
    input.closest('form')!.dispatchEvent(new Event('submit'));
    expect(sent('PUT', 'SupervisionTenders/SecretValue/5').request.body).toEqual({
      value: null,
      rowVersion: 'r1',
    });
  });
});
