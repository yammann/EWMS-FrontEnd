import { SupervisionDocument, SupervisionDocumentPrint } from '../data-access/supervision.models';
import { committeeMembers } from '../testing/acceptance-fixture';
import { paperText } from '../testing/paper-text';
import { printFixture } from '../testing/print-fixture';
import {
  awardSample,
  bidSample,
  paperSample,
  sessionSample,
  tenderSample,
} from '../testing/tender-samples';
import { Paper } from './paper';
import {
  awardOfNotice,
  awardPaper,
  noticePaper,
  openingCommitteePaper,
  sessionMinutesPaper,
} from './tender-papers';

const bidsTable = (paper: Paper) => paper.blocks.find((b) => b.table)!.table!;
/** إخطار كما يعيده الخادم للطباعة */
const notice = (document: object, awardDeadline: string | null = null) => {
  const base = awardSample({}, { id: 64, kind: 64, kindName: 'إخطار بالترسية' }).document;
  const print = printFixture(base);
  return {
    ...print,
    document: {
      ...print.document,
      documentDate: '2027-01-22T00:00:00',
      validUntil: '2027-02-05T00:00:00',
      tender: { ...base.tender!, awardDeadline },
      ...document,
    },
  } as SupervisionDocumentPrint;
};

describe('أوراق التعاقد', () => {
  it('قرار لجنة الفض يغطي عمليات الفرع، وأعضاؤه في جدول', () => {
    const document = {
      ...sessionSample().document,
      kind: 61,
      kindName: 'قرار تشكيل لجنة الفض المالية',
      tender: null,
      validUntil: '2027-03-01T00:00:00',
      members: committeeMembers,
    } as unknown as SupervisionDocument;
    const paper = openingCommitteePaper(printFixture(document, { ownerName: null }));
    expect(paper.fields.map((f) => f.value)).toEqual(['كل عمليات الفرع', '2027/03/01']);
    expect(paper.blocks[0].table!.rows).toHaveLength(2);
    expect(paper.blocks[1].text).toContain('المغلفات المالية');
    expect(paper.members).toBeUndefined();
  });

  it('محضر الوثائق يبقى بنتائج جلسته بعد أن تتقدم العملية', () => {
    const s = sessionSample({
      noKinship: false,
      bids: [
        bidSample({ docsScore: 80, status: 6, price: 900 }),
        bidSample({ id: 22, sequence: 2, docsScore: 40, status: 3, exclusionReason: 'بلا رخصة' }),
        // انسحب بعد فوزه: كان مؤهلاً يوم الجلسة
        bidSample({ id: 23, sequence: 3, docsScore: 70, status: 9, price: 950 }),
        bidSample({ id: 24, sequence: 4, status: 9, exclusionReason: 'اعتذر' }),
      ],
    });
    const paper = sessionMinutesPaper(printFixture(s.document), s, committeeMembers);
    expect(bidsTable(paper).rows.map((r) => r.slice(2))).toEqual([
      ['مؤهل', '80', ''],
      ['مستبعد', '40', 'بلا رخصة'],
      ['مؤهل', '70', ''],
      ['منسحب', '', 'اعتذر'],
    ]);
    const text = paperText(paper);
    expect(text).toContain(
      'اللجنة المكونة من رئيسة اللجنة وعضو من المالك، وذلك في يوم السبت 2027/01/16 الساعة 10:00 في قاعة الفرع من فرع الإشراف الهندسي',
    );
    expect(text).toContain('إعلان المناقصة (عرض السعر) رقم ……');
    expect(text).toContain('تم التحقق من عدم ورود أي من المتقدمين كمحرومين');
    expect(text).toContain('لم تقرّ اللجنة بعدم وجود صلة قرابة');
    expect(text).toContain('قامت اللجنة بالتحقق من اكتمال وثائق كل عارض');
    expect(text).not.toContain('توصي اللجنة');
  });

  it('المحضر الفني لا يذكر ما تلاه', () => {
    const bids = [5, 4, 8, 2].map((status, i) =>
      bidSample({
        id: i,
        sequence: i + 1,
        status,
        technicalScore: 60,
        exclusionReason: 'دون الحد',
      }),
    );
    const s = sessionSample({ phase: 2, phaseName: 'الفني', bids });
    const rows = bidsTable(sessionMinutesPaper(printFixture(s.document), s, [])).rows;
    expect(rows.map((r) => [r[2], r[4]])).toEqual([
      ['فشل', 'دون الحد'],
      ['نجح', ''],
      ['نجح', ''],
      ['', ''],
    ]);
  });

  it('المحضر المالي بالأسعار مرتبة وتوصيته، وأعمدته بعدد خلاياه', () => {
    const bids = [
      bidSample({ id: 1, sequence: 1, price: 1000, rank: 2, durationDays: 60, finalPercent: 80 }),
      bidSample({
        id: 2,
        sequence: 2,
        contractorName: 'شركة باء',
        price: 900,
        rank: 1,
        durationDays: 50,
        finalPercent: 90,
        percentOfSecret: 95,
      }),
    ];
    const tender = tenderSample({ hasSecretValue: true, announcementNumber: '17' });
    const over = { phase: 3, phaseName: 'المالي', bids };
    const s = sessionSample({
      ...over,
      recommendedBidId: 2,
      recommendedName: 'شركة باء',
      isUnanimous: true,
    });
    const paper = sessionMinutesPaper(printFixture(s.document), s, [], tender);
    const table = bidsTable(paper);
    expect(table.rows[0].slice(0, 3)).toEqual(['2', 'شركة باء', '900 $']);
    for (const row of table.rows) expect(row).toHaveLength(table.head.length);
    const text = paperText(paper);
    expect(text).toContain('رقم 17');
    expect(text).toContain('تم استلام السعر المتوقع من قسم التسعير');
    expect(text).toContain(
      'بنسبة 10% اعتماداً على العرض المالي للعارض الأقل (900 $)، ونسبة سعره إلى السعر المتوقع من قسم التسعير 95%.',
    );
    expect(text).toContain(
      'توصي اللجنة بالإجماع بإرساء المشروع على العارض شركة باء بقيمة 900 $ ولمدة 50 يوماً،',
    );
    const failed = sessionSample({ ...over, isUnanimous: false }, { summary: 'الأسعار مرتفعة' });
    expect(paperText(sessionMinutesPaper(printFixture(failed.document), failed, []))).toContain(
      'توصي اللجنة بالأغلبية بإعلان فشل المناقصة.',
    );
    const unwritten = sessionSample(over);
    expect(
      paperText(sessionMinutesPaper(printFixture(unwritten.document), unwritten, [])),
    ).toContain('توصي اللجنة (بالإجماع / بالأغلبية) بإرساء المشروع على العارض ……');
  });

  it('كتاب الترسية بقيمتها بعد التفاوض، وسبب اختيار غير الموصى به', () => {
    const a = awardSample(
      { value: 750, isRecommended: false, reserveName: 'شركة جيم' },
      { summary: 'اعتذر الأول' },
    );
    const session = sessionSample({ phase: 3, bids: [bidSample({ price: 800, rank: 1 })] });
    const paper = awardPaper(printFixture(a.document), a, committeeMembers, session);
    const text = paperText(paper);
    expect(text).toContain('في (دمشق، المزة) رقم مشروع /');
    expect(text).toContain('يوم الخميس 2026/12/10');
    expect(bidsTable(paper).rows).toHaveLength(1);
    expect(text).toContain(
      'الاعتماد على شركة باء بقيمة 750 $ (وسعر عرضه 800 $) ولمدة 60 يوماً، وفي حال الاعتذار يتم الانتقال إلى المقاول التالي شركة جيم.',
    );
    expect(paper.blocks.at(-1)!.title).toContain('غير من أوصى به');
    // من لا يرى محضر الجلسة: بلا جدول ولا وعد به
    const plain = awardPaper(printFixture(a.document), a, [], null);
    expect(plain.blocks.some((b) => b.table)).toBe(false);
    expect(paperText(plain)).not.toContain('كالتالي');
  });

  it('الإخطار باسم الفائز ومهلته، وبخانات فارغة لمن لا يرى الترسية', () => {
    const text = paperText(noticePaper(notice({}), awardSample()));
    expect(text).toContain('موجه لعناية: السيد / السادة شركة باء');
    expect(text).toContain('كتاب اعتماد مقاول رقم TA-27-0001');
    expect(text).toContain('بالقيمة الإجمالية 800 $ والمدة التعاقدية 60 يوماً');
    expect(text).toContain('أقصاها 14 يوماً من تاريخ الكتاب (حتى 2027/02/05)');
    expect(text).not.toContain('التفاوض');
    const blank = paperText(noticePaper(notice({}), null));
    expect(blank).toMatch(/السادة …+\n/);
    expect(blank).toMatch(/بالقيمة الإجمالية …+ والمدة التعاقدية …+\./);
  });

  it('إخطار فائز انسحب لا يُطبع باسم من جاء بعده', () => {
    const award = (documentId: number, documentDate: string) =>
      paperSample(63, { documentId, documentDate });
    const papers = [award(70, '2027-02-10T00:00:00'), award(63, '2027-01-20T00:00:00')];
    expect(awardOfNotice(notice({}), papers)).toBe(70);
    expect(awardOfNotice(notice({ status: 3 }, '2027-02-05T00:00:00'), papers)).toBe(70);
    expect(awardOfNotice(notice({ status: 3 }), papers)).toBe(63);
    // كتابان قبله: لا يُجزم بصاحبه
    expect(
      awardOfNotice(notice({ status: 3, documentDate: '2027-02-10T00:00:00' }), papers),
    ).toBeNull();
    expect(awardOfNotice(notice({}), [])).toBeNull();
  });
});
