import { TestBed } from '@angular/core/testing';
import { ConfirmService } from '@shared/ui/confirm.service';
import { acceptanceFixture, finalAcceptanceFixture } from '../../testing/acceptance-fixture';
import { supervisionTest } from '../../testing/supervision-testing';
import { AcceptanceRecordPage } from './acceptance-record-page';

describe('AcceptanceRecordPage', () => {
  function open(record = acceptanceFixture()) {
    const { id } = record.document;
    const t = supervisionTest({ id });
    const view = t.create(AcceptanceRecordPage);
    t.answer(`SupervisionAcceptances/Get/${id}`, record);
    view.fixture.detectChanges();
    return { ...t, ...view };
  }

  it('المؤقت: قرار اللجنة وضمانه وحسوماته، وما يصير إليه العقد', () => {
    const { text, el } = open();
    expect(text()).toContain('يصير العقد مستلماً مؤقتاً، ويبدأ ضمانه من 2026/12/20 إلى 2027/12/20');
    expect(text()).toContain('حسومات المخالصات1,200');
    expect(text()).toContain('رئيسة اللجنة');
    expect(el.querySelector('a[href="/supervision/documents/40"]')).not.toBeNull();
  });

  it('إرساله للتوقيع يُؤكَّد بأثره، لأنه يُؤرشف وحده مع آخر توقيع', async () => {
    const { button } = open(acceptanceFixture({}, { canSubmit: true }));
    const ask = vi.spyOn(TestBed.inject(ConfirmService), 'ask').mockResolvedValue(false);
    button('إرسال للتوقيع')!.click();
    expect(ask.mock.calls[0][0]).toContain('يصير العقد مستلماً مؤقتاً');
  });

  it('النهائي: مطالبة المقاول ومحضره المؤقت، والمرفوض بلا أثر', () => {
    const { text } = open(finalAcceptanceFixture());
    expect(text()).toContain('يصير العقد مستلماً نهائياً');
    expect(text()).toContain('كتاب مطالبة المقاول77');
    expect(text()).not.toContain('حسومات المخالصات');
    TestBed.resetTestingModule();
    const rejected = open(finalAcceptanceFixture({ result: 3, resultName: 'مرفوض' }));
    expect(rejected.text()).toContain('فيُؤرشف ولا يتغيّر العقد');
    TestBed.resetTestingModule();
    expect(open(finalAcceptanceFixture({}, { status: 3 })).text()).not.toContain('حين يُؤرشف');
  });
});
