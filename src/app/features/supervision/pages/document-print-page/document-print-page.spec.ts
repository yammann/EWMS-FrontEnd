import { acceptanceFixture, committeeMembers } from '../../testing/acceptance-fixture';
import { printFixture, printSignature } from '../../testing/print-fixture';
import { qualityFixture } from '../../testing/quality-fixture';
import { supervisionTest } from '../../testing/supervision-testing';
import { awardSample, bidSample, sessionSample, tenderSample } from '../../testing/tender-samples';
import { DocumentPrintPage } from './document-print-page';

const PNG = 'data:image/png;base64,AA==';

describe('DocumentPrintPage', () => {
  it('المحضر المؤقت: مخالصات الأقسام بحسوماتها، والتواقيع بصورها، ومربعات من يوقّع على الورق', () => {
    const t = supervisionTest({ id: 45 });
    const { fixture, el, text } = t.create(DocumentPrintPage);
    const record = acceptanceFixture();
    t.answer(
      'SupervisionDocuments/Print/45',
      printFixture(record.document, {
        signatures: [
          printSignature(1, { kind: 2, userId: 54, capacity: 'رئيس اللجنة' }, PNG),
          printSignature(2, {
            isClearance: true,
            capacity: 'المالية',
            signerName: 'محاسب',
            note: 'سلفة غير مسددة',
            deductionAmount: 1200,
          }),
          printSignature(3, { note: 'مع المتابعة' }),
        ],
      }),
    );
    t.answer('SupervisionAcceptances/Get/45', record);
    t.answer('SupervisionDocuments/Get/40', { members: committeeMembers });
    fixture.detectChanges();
    expect(el.querySelector('h1')!.textContent).toContain('مع مخالصات الأقسام');
    expect(el.querySelector('.clearances tbody')!.textContent).toMatch(/المالية.*سلفة.*1,200/s);
    const boxes = [...el.querySelectorAll('.signers > div')].map((x) => [
      x.querySelector('strong')!.textContent,
      !!x.querySelector('img'),
    ]);
    expect(boxes).toEqual([
      ['رئيس اللجنة', true],
      ['عضو', false],
      ['المقاول', false],
      ['مندوب مالك المشروع', false],
      ['رئيس الفرع', false],
    ]);
    expect(text()).toContain('ملاحظات الموقّعين');
    expect(text()).not.toContain('لم تُرسل الوثيقة');
  });

  it('من لا يرى قرار اللجنة تُطبع له من سطور تواقيعها، ومربع لكل من يوقّع على الورق', () => {
    const t = supervisionTest({ id: 45 });
    const { fixture, el } = t.create(DocumentPrintPage);
    const record = acceptanceFixture({}, { paperSigners: 1 });
    t.answer(
      'SupervisionDocuments/Print/45',
      printFixture(record.document, {
        signatures: [
          printSignature(
            1,
            { kind: 2, userId: 54, capacity: 'رئيس اللجنة', signerName: 'رئيسة اللجنة' },
            PNG,
          ),
        ],
      }),
    );
    t.answer('SupervisionAcceptances/Get/45', record);
    t.http
      .expectOne((r) => r.url.endsWith('SupervisionDocuments/Get/40'))
      .flush(null, { status: 403, statusText: 'Forbidden' });
    fixture.detectChanges();
    const boxes = [...el.querySelector('.signers')!.children].map((x) => [
      x.querySelector('strong')!.textContent,
      x.querySelector('.name')!.textContent,
    ]);
    expect(boxes).toEqual([
      ['رئيس اللجنة', 'رئيسة اللجنة'],
      ['عضو اللجنة', ''],
    ]);
  });

  it('تقرير الجودة: مراجعه المتحقق منها، وما لم يُرسل يُطبع مسودة', () => {
    const t = supervisionTest({ id: 41 });
    const { fixture, el, text } = t.create(DocumentPrintPage);
    const record = qualityFixture({}, { id: 41 });
    t.answer('SupervisionLookups/Enums', {
      checkedReferences: [
        { value: 1, name: 'العقد وملحقاته' },
        { value: 2, name: 'المخططات' },
      ],
    });
    const print = printFixture(record.document, { signatures: [] });
    t.answer('SupervisionDocuments/Print/41', {
      ...print,
      document: { ...print.document, status: 1, statusName: 'مسودة' },
    });
    t.answer('SupervisionAttachments/GetAll', []);
    t.answer('SupervisionQualityReports/Get/41', record);
    fixture.detectChanges();
    expect(text()).toContain('لم تُرسل الوثيقة للتوقيع');
    expect(el.querySelector('.ref')!.textContent).toContain('مسودة');
    expect([...el.querySelectorAll('.checks li')].map((x) => x.textContent!.trim()[0])).toEqual([
      '☑',
      '☐',
    ]);
    expect([...el.querySelectorAll('.signers .name')].map((x) => x.textContent)).toEqual([
      'مهندسة الجودة',
      'عضو من المالك',
    ]);
  });

  it('قرار اللجنة يكفيه رأسه: أعضاؤه في جدول، ولا يوقّعونه', () => {
    const t = supervisionTest({ id: 40 });
    const { fixture, el, text } = t.create(DocumentPrintPage);
    t.answer(
      'SupervisionDocuments/Print/40',
      printFixture(acceptanceFixture({}, { id: 40, kind: 40, members: committeeMembers }).document),
    );
    fixture.detectChanges();
    expect(text()).toContain('مهمة اللجنة');
    expect(el.querySelector('.lines tbody')!.textContent).toContain('رئيسة اللجنة');
    expect(el.querySelectorAll('.signers > div')).toHaveLength(1);
  });

  it('محضر جلسة الفض: لجنته بلا منظم الجلسات ومعها المتمم، وأسعاره بعملة العملية', () => {
    const t = supervisionTest({ id: 62 });
    const { fixture, el, text } = t.create(DocumentPrintPage);
    const added = { ...committeeMembers[1], role: 4, name: 'عضو متمم', roleName: 'عضو متمم' };
    const organizer = { ...committeeMembers[1], role: 3, name: 'منظم الجلسات' };
    const s = sessionSample(
      { phase: 3, phaseName: 'المالي', bids: [bidSample({ price: 900, rank: 1 })] },
      { members: [...committeeMembers, organizer, added] },
    );
    t.answer('SupervisionDocuments/Print/62', printFixture(s.document));
    t.answer('SupervisionTenderSessions/Get/62', s);
    t.answer('SupervisionTenders/Get/5', tenderSample({ currency: 2 }));
    fixture.detectChanges();
    expect(text()).toContain('900 ل.س');
    expect(el.querySelector('.head')!.textContent).toContain('Ministry of Defense');
    expect(el.querySelector('.issued')!.textContent).toContain('1448/07/16');
    // رئيس الفرع وحده تحت التاريخ
    expect(el.querySelector('.closing .signers')!.textContent).toContain('رئيس الفرع');
    expect(el.querySelectorAll('.signers')).toHaveLength(2);
    expect(
      [...el.querySelector('.signers')!.querySelectorAll('.name')].map((x) => x.textContent),
    ).toEqual(['رئيسة اللجنة', 'عضو من المالك', 'عضو متمم']);
  });

  it('إخطار الترسية يُطبع لمن لا يرى العملية، واسم الفائز فارغ', () => {
    const t = supervisionTest({ id: 64 });
    const { fixture, el, text } = t.create(DocumentPrintPage);
    const { document } = awardSample({}, { id: 64, kind: 64, kindName: 'إخطار بالترسية' });
    t.answer('SupervisionDocuments/Print/64', printFixture(document));
    t.http
      .expectOne((r) => r.url.endsWith('SupervisionTenders/Get/5'))
      .flush(null, { status: 403, statusText: 'Forbidden' });
    fixture.detectChanges();
    expect(el.querySelector('h1')!.textContent).toContain('إخطار بالترسية');
    expect(text()).toMatch(/السيد \/ السادة …/);
    expect(text()).toContain('نسخة إلى:');
    expect(el.querySelector('.grid')).toBeNull();
  });

  it('كتاب الترسية يُطبع بلا جدول النتائج لمن لا يرى محضر جلسته', () => {
    const t = supervisionTest({ id: 63 });
    const { fixture, el, text } = t.create(DocumentPrintPage);
    const a = awardSample({}, { members: committeeMembers });
    t.answer('SupervisionDocuments/Print/63', printFixture(a.document));
    t.answer('SupervisionTenderAwards/Get/63', a);
    t.http
      .expectOne((r) => r.url.endsWith('SupervisionTenderSessions/Get/62'))
      .flush(null, { status: 403, statusText: 'Forbidden' });
    fixture.detectChanges();
    expect(text()).toContain('تم الاتفاق على الاعتماد على');
    expect(el.querySelector('.lines')).toBeNull();
    expect(el.querySelector('.signers .name')!.textContent).toBe('رئيسة اللجنة');
  });
});
