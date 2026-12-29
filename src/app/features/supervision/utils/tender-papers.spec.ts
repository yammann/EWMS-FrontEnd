import { SupervisionDocument, SupervisionDocumentPrint } from '../data-access/supervision.models';
import { committeeMembers } from '../testing/acceptance-fixture';
import { printFixture } from '../testing/print-fixture';
import { awardSample, bidSample, paperSample, sessionSample } from '../testing/tender-samples';
import { Paper } from './paper';
import {
  awardOfNotice,
  awardPaper,
  noticePaper,
  openingCommitteePaper,
  sessionMinutesPaper,
} from './tender-papers';

const value = (paper: Paper, label: string) =>
  [...paper.fields, ...paper.blocks.flatMap((b) => b.fields ?? [])].find((f) => f.label === label)
    ?.value;
const bidsTable = (paper: Paper) => paper.blocks.find((b) => b.title === 'نتائج العروض')!.table!;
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
      ['80', 'مؤهل', ''],
      ['40', 'مستبعد', 'بلا رخصة'],
      ['70', 'مؤهل', ''],
      ['', 'منسحب', 'اعتذر'],
    ]);
    const answers = paper.blocks[0].table!.rows.map((r) => r[1]);
    expect(answers).toEqual(['نعم', 'نعم', 'لا']);
    expect(paper.blocks.some((b) => b.title === 'توصية اللجنة')).toBe(false);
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
    expect(rows.map((r) => r.slice(3))).toEqual([
      ['راسب فنياً', 'دون الحد'],
      ['ناجح فنياً', ''],
      ['ناجح فنياً', ''],
      ['', ''],
    ]);
  });

  it('المحضر المالي بالأسعار مرتبة وتوصيته، وأعمدته بعدد خلاياه', () => {
    const bids = [
      bidSample({ id: 1, sequence: 1, price: 1000, rank: 2, durationDays: 60, finalPercent: 80 }),
      bidSample({ id: 2, sequence: 2, price: 900, rank: 1, durationDays: 50, finalPercent: 90 }),
    ];
    const over = { phase: 3, phaseName: 'المالي', bids };
    const s = sessionSample({ ...over, recommendedName: 'شركة باء', isUnanimous: true });
    const paper = sessionMinutesPaper(printFixture(s.document), s, [], 1);
    const table = bidsTable(paper);
    expect(table.rows[0].slice(0, 3)).toEqual(['2', 'شركة البناء', '900 $']);
    for (const row of table.rows) expect(row).toHaveLength(table.head.length);
    expect(paper.blocks[2].text).toBe('توصي اللجنة بالترسية على شركة باء، بالإجماع.');
    const failed = sessionSample({ ...over, isUnanimous: false }, { summary: 'الأسعار مرتفعة' });
    expect(sessionMinutesPaper(printFixture(failed.document), failed, []).blocks[2].text).toBe(
      'توصي اللجنة بإعلان فشل العملية، بالأغلبية.',
    );
  });

  it('كتاب الترسية بقيمتها بعد التفاوض، وسبب اختيار غير الموصى به', () => {
    const a = awardSample({ value: 750, isRecommended: false }, { summary: 'اعتذر الأول' });
    const paper = awardPaper(printFixture(a.document), a, committeeMembers);
    expect(value(paper, 'قيمة الترسية')).toBe('750 $');
    expect(value(paper, 'سعر العرض كما قُدّم')).toBe('800 $');
    expect(paper.blocks.at(-1)!.title).toContain('غير من أوصى به');
    expect(value(paper, 'المقاول')).toBeUndefined();
  });

  it('الإخطار باسم الفائز ومهلته، وبخانات فارغة لمن لا يرى الترسية', () => {
    const paper = noticePaper(notice({}), awardSample());
    expect(paper.intro).toBe('إلى السادة: شركة باء');
    expect(paper.blocks[1].text).toContain('2027/02/05');
    const blank = noticePaper(notice({}), null);
    expect(value(blank, 'قيمة الترسية')).toBe('');
    expect(blank.blocks[0].fields).toHaveLength(paper.blocks[0].fields!.length);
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
