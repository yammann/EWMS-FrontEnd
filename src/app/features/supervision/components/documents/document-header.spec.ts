import { TestBed } from '@angular/core/testing';
import { ConfirmService } from '@shared/ui/confirm.service';
import { supervisionTest } from '../../testing/supervision-testing';
import { SupervisionDocument } from '../../data-access/supervision.models';
import { DocumentHeader } from './document-header';

const DOC = {
  id: 9,
  projectId: 4,
  projectCode: 'S-1',
  projectName: 'بناء المدرسة',
  contract: {
    id: 12,
    number: '15',
    title: 'الأعمال المدنية',
    contractorName: 'شركة البناء',
    status: 3,
  },
  kind: 3,
  kindName: 'أمر المباشرة',
  number: 'P0202-26-0001',
  paperNumber: '44/م',
  documentDate: '2026-12-20T00:00:00',
  sourceName: 'من الإدارة',
  status: 1,
  statusName: 'مسودة',
  statusReason: null,
  isElectronic: false,
  needsScan: true,
  hasSignedScan: true,
  warnings: [],
  createdByName: 'سامر',
  createdAt: '2026-12-20T09:00:00',
  rowVersion: 'v1',
  canArchive: true,
  canReturnToDraft: false,
  archiveBlockedReason: null,
} as unknown as SupervisionDocument;

describe('DocumentHeader', () => {
  function open(over: Partial<SupervisionDocument> = {}) {
    const t = supervisionTest({ permissions: ['ViewSupervisionContracts'] });
    const view = t.create(DocumentHeader, { doc: { ...DOC, ...over } });
    const confirm = vi.spyOn(TestBed.inject(ConfirmService), 'ask');
    return { ...t, ...view, confirm };
  }
  const steps = (el: HTMLElement) =>
    [...el.querySelectorAll('app-step-track li')].map(
      (li) => `${li.querySelector('.label')?.textContent?.trim()}:${li.className}`,
    );

  it('مسار الورقة: مسودة، ثم صورة موقّعة، ثم أرشفة', () => {
    expect(steps(open({ hasSignedScan: false }).el)).toEqual([
      'مسودة:current',
      'صورة موقّعة:next',
      'أرشفة:next',
    ]);
  });

  it('بعد رفع الصورة تصير الأرشفة هي الخطوة الجارية', () => {
    expect(steps(open().el)).toEqual(['مسودة:done', 'صورة موقّعة:done', 'أرشفة:current']);
  });

  it('وثيقة تعاقد: عمليتها مكان العقد، وقرار لجنة الفض بلا مشروع', () => {
    const tender = { id: 3, number: 'TN-26-0001', title: 'توريد مولدات' };
    const session = open({ contract: null, tender } as unknown as Partial<SupervisionDocument>);
    expect(session.text()).toContain('عملية التعاقد');
    expect(session.text()).toContain('توريد مولدات');
    expect(session.text()).not.toContain('تخص المشروع كله');
    TestBed.resetTestingModule();
    const committee = open({
      contract: null,
      projectId: null,
      projectCode: null,
      projectName: null,
    });
    expect(committee.text()).toContain('كل عمليات التعاقد في الفرع');
    expect(committee.text()).not.toContain('تخص المشروع كله');
  });

  it('المؤرشفة تكتمل خطواتها', () => {
    expect(steps(open({ status: 3 }).el).every((s) => s.endsWith(':done'))).toBe(true);
  });

  it('الملغاة يقف مسارها عند الإلغاء', () => {
    expect(steps(open({ status: 5, statusName: 'ملغاة' }).el)).toEqual([
      'مسودة:done',
      'ملغاة:stopped',
    ]);
  });

  const SIGNING = {
    isElectronic: true,
    needsScan: false,
    hasSignedScan: false,
    canArchive: false,
    status: 2,
    statusName: 'بانتظار التواقيع',
    signaturesCount: 2,
    signedCount: 1,
    signatures: [],
  };

  it('الإلكترونية تُرسل للتوقيع بعد تأكيد، وما يمنع إرسالها ظاهر', async () => {
    const draft = { ...SIGNING, status: 1, signaturesCount: 0, signedCount: 0 };
    const blocked = open({ ...draft, canSubmit: false, submitBlockedReason: 'لا أعضاء في اللجنة' });
    expect(blocked.text()).toContain('لا أعضاء في اللجنة');
    expect(blocked.button('إرسال للتوقيع')!.disabled).toBe(true);
    TestBed.resetTestingModule();

    const { button, confirm, sent, c, el } = open({
      ...draft,
      canSubmit: true,
      submitBlockedReason: null,
    });
    expect(steps(el)).toEqual(['مسودة:current', 'التواقيع:next', 'أرشفة:next']);
    const changed = vi.fn();
    c.changed.subscribe(changed);
    confirm.mockResolvedValueOnce(true);
    button('إرسال للتوقيع')!.click();
    await Promise.resolve();
    await Promise.resolve();
    const request = sent('PUT', 'SupervisionDocuments/Submit/9');
    expect(request.request.body).toEqual({ rowVersion: 'v1' });
    request.flush({});
    expect(changed).toHaveBeenCalledOnce();
  });

  it('أثناء التوقيع: الإعادة سحبٌ يمحو ما وُقّع، والصورة اللازمة تُطلب قبل آخر توقيع', () => {
    const { button, fixture, text, el } = open({
      ...SIGNING,
      needsScan: true,
      canReturnToDraft: true,
    });
    expect(steps(el)).toEqual(['مسودة:done', 'التواقيع:current', 'صورة موقّعة:next', 'أرشفة:next']);
    expect(text()).toContain('قبل آخر توقيع');
    button('سحب من التوقيع')!.click();
    fixture.detectChanges();
    expect(text()).toContain('تُمحى التواقيع التي تمّت');
  });

  it('اكتملت تواقيعها ولا يملك القارئ الأرشفة: يُقال له ما بقي', () => {
    const signed = { ...SIGNING, signedCount: 2, needsScan: true, hasSignedScan: true };
    const reader = open(signed);
    expect(reader.button('أرشفة')).toBeUndefined();
    expect(reader.text()).toContain('بقيت الأرشفة على من يملك صلاحيتها');
    TestBed.resetTestingModule();
    const archivist = open({ ...signed, canArchive: true });
    expect(archivist.button('أرشفة')).toBeDefined();
    expect(archivist.text()).not.toContain('بقيت الأرشفة');
  });

  it('المرفوضة يقف توقيعها، ويقول رأسها ما يحدث عند تعديلها', () => {
    const { el, text } = open({
      ...SIGNING,
      status: 4,
      statusName: 'مرفوضة',
      statusReason: 'الكمية ناقصة',
      canEdit: true,
    });
    expect(steps(el)).toEqual(['مسودة:done', 'التواقيع:stopped', 'أرشفة:next']);
    expect(text()).toContain('الكمية ناقصة');
    expect(text()).toContain('يمحو تواقيعها');
  });

  it('سبب تعطّل الأرشفة ظاهر بجانب زرها المعطّل', () => {
    const { el, text } = open({
      canArchive: false,
      hasSignedScan: false,
      archiveBlockedReason: 'ارفع صورة الوثيقة الموقّعة أولاً',
    });
    expect(text()).toContain('ارفع صورة الوثيقة الموقّعة أولاً');
    const button = el.querySelector<HTMLButtonElement>('.blocked button')!;
    expect(button.disabled).toBe(true);
    expect(button.getAttribute('aria-describedby')).toBe('archive-blocked');
  });

  it('أرشفة أمر المباشرة تُؤكَّد بأثرها في مدة العقد قبل إرسالها', async () => {
    const { button, confirm, sent, c } = open();
    const changed = vi.fn();
    c.changed.subscribe(changed);
    confirm.mockResolvedValueOnce(false);
    button('أرشفة')!.click();
    await Promise.resolve();
    expect(confirm.mock.calls[0]![0]).toContain('تبدأ مدته');
    confirm.mockResolvedValueOnce(true);
    button('أرشفة')!.click();
    await Promise.resolve();
    await Promise.resolve();
    const request = sent('PUT', 'SupervisionDocuments/Archive/9');
    expect(request.request.body).toEqual({ rowVersion: 'v1' });
    request.flush({});
    expect(changed).toHaveBeenCalledOnce();
  });

  it('الإعادة إلى مسودة تحمل السبب، وحوارها يقول أثرها في العقد', () => {
    const { button, c, sent, fixture, text } = open({
      status: 3,
      canArchive: false,
      canReturnToDraft: true,
    });
    button('إعادة إلى مسودة')!.click();
    fixture.detectChanges();
    expect(text()).toContain('بانتظار المباشرة');
    c.returnToDraft('تاريخ خاطئ');
    expect(sent('PUT', 'SupervisionDocuments/ReturnToDraft/9').request.body).toEqual({
      reason: 'تاريخ خاطئ',
      rowVersion: 'v1',
    });
  });
});
