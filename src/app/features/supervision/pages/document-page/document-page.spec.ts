import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { signatureFixture } from '../../testing/signature-fixture';
import { supervisionTest } from '../../testing/supervision-testing';
import { DocumentPage } from './document-page';

const DOC = {
  id: 9,
  projectId: 4,
  projectCode: 'S-1',
  projectName: 'مدرسة',
  contract: null,
  kind: 12,
  kindName: 'كتاب آخر',
  number: 'DOC-26-0001',
  documentDate: '2026-12-20T00:00:00',
  sourceName: 'من الإدارة',
  status: 1,
  statusName: 'مسودة',
  summary: 'كتاب من المالك',
  needsScan: true,
  hasSignedScan: false,
  warnings: ['تاريخ الورقة قبل العقد'],
  people: [{ userId: null, name: 'ممثل المالك', title: 'المالك' }],
  members: [],
  createdByName: 'سامر',
  createdAt: '2026-12-20T09:00:00',
  canEdit: true,
  canDelete: true,
  canAttach: true,
};

describe('DocumentPage', () => {
  function open(doc: object) {
    const t = supervisionTest({ id: 9 });
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const view = t.create(DocumentPage);
    t.answer('SupervisionDocuments/Get/9', doc);
    view.fixture.detectChanges();
    return { ...t, ...view, navigate };
  }

  it('يعرض الوثيقة بتنبيهاتها وأسمائها، ويُعدّ رفع صورتها الموقّعة', () => {
    const { text, button, c, navigate } = open(DOC);
    expect(text()).toContain('كتاب من المالك');
    expect(text()).toContain('تاريخ الورقة قبل العقد');
    expect(text()).toContain('ممثل المالك');
    expect(button('تعديل')).toBeDefined();
    expect(c.nextAttachment(c.page.record()!)).toBe(1);
    expect(navigate).not.toHaveBeenCalled();
  });

  it('زيارة وصل إليها من إشعار تُفتح في صفحتها', () => {
    expect(open({ ...DOC, kind: 4 }).navigate).toHaveBeenCalledWith(['/supervision/visits', 9], {
      replaceUrl: true,
    });
  });

  it('قرار لجنة الاستلام يُعدَّل من هنا، وتواقيعه ظاهرة أثناء توقيعه', () => {
    const signing = {
      ...DOC,
      kind: 40,
      isElectronic: true,
      status: 2,
      canEdit: false,
      signaturesCount: 1,
      signedCount: 0,
      signatures: [signatureFixture()],
    };
    const { button, text } = open(signing);
    expect(button('تعديل')).toBeUndefined();
    expect(text()).toContain('التواقيع 0 من 1');
    TestBed.resetTestingModule();
    expect(open({ ...DOC, kind: 40, isElectronic: true }).button('تعديل')).toBeDefined();
  });
});
