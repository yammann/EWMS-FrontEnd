import {
  acceptanceFixture,
  committeeMembers,
  finalAcceptanceFixture,
} from '../testing/acceptance-fixture';
import { evaluationFixture } from '../testing/evaluation-fixture';
import { handoverFixture } from '../testing/handover-fixture';
import { paperText } from '../testing/paper-text';
import { penaltyFixture } from '../testing/penalty-fixture';
import { priceMatchFixture } from '../testing/price-match-fixture';
import { printFixture, printSignature } from '../testing/print-fixture';
import { qualityFixture } from '../testing/quality-fixture';
import { materialFixture, surveyFixture } from '../testing/report-fixtures';
import {
  acceptancePaper,
  committeePaper,
  evaluationPaper,
  handoverPaper,
  materialPaper,
  penaltyPaper,
  priceMatchPaper,
  qualityPaper,
  surveyPaper,
} from './acceptance-papers';
import { Paper, fieldRows, memberSigners, roleSigners } from './paper';

const value = (paper: Paper, label: string) =>
  [...paper.fields, ...paper.blocks.flatMap((b) => b.fields ?? [])].find((f) => f.label === label)
    ?.value;
const table = (paper: Paper) => paper.blocks.find((b) => b.table)!.table!;

describe('أوراق وثائق الاستلام', () => {
  it('كل جدول أعمدته بعدد خلاياه، وكل ورقة ببيانات المشروع والمقاول', () => {
    const of = <T extends { document: Parameters<typeof printFixture>[0] }>(
      record: T,
      paper: (p: ReturnType<typeof printFixture>, r: T) => Paper,
    ) => paper(printFixture(record.document), record);
    const papers = [
      of(qualityFixture(), qualityPaper),
      of(surveyFixture(), surveyPaper),
      of(priceMatchFixture(), priceMatchPaper),
      of(materialFixture(), materialPaper),
      of(acceptanceFixture(), (p, r) => acceptancePaper(p, r, committeeMembers)),
      of(finalAcceptanceFixture(), (p, r) => acceptancePaper(p, r, committeeMembers)),
      of(handoverFixture(), handoverPaper),
      committeePaper(
        printFixture(acceptanceFixture({}, { kind: 40, members: committeeMembers }).document),
      ),
    ];
    for (const paper of papers) {
      expect(value(paper, 'المقاول'), paper.title).toBe('شركة البناء');
      expect(value(paper, 'موقع المشروع / المحافظة')).toBe('دمشق، المزة');
      for (const t of paper.blocks.flatMap((b) => b.table ?? []))
        for (const row of t.rows) expect([1, t.head.length], paper.title).toContain(row.length);
    }
  });

  it('مرحلة المشروع يوم الوثيقة، لا كما صارت بعدها', () => {
    const { document } = surveyFixture();
    const contract = { ...document.contract!, statusName: 'مستلم نهائياً' };
    const stage = (over: object) =>
      value(
        surveyPaper(printFixture({ ...document, contract }, over), surveyFixture()),
        'مرحلة المشروع',
      );
    expect(stage({ endOfWorksDate: document.documentDate })).toBe('انتهت الأعمال');
    expect(stage({ endOfWorksDate: null })).toBe('مستلم نهائياً');
  });

  it('مطابقة الكشوف: الفرق بكلمته، والخلاصة بصافيها', () => {
    const record = priceMatchFixture();
    const paper = priceMatchPaper(printFixture(record.document), record);
    expect(table(paper).rows.map((r) => [r[5], r[7], r[8]])).toEqual([
      ['-10', '100', 'حسم'],
      ['5', '50', 'إضافة'],
      ['0', '0', 'مطابق'],
    ]);
    expect(value(paper, 'صافي قيمة التعديل المالي')).toBe('حسم 50 $');
  });

  it('المحضر المؤقت: ضمانه ومن يوقّع على الورق. والمرفوض بلا ضمان، والنهائي بمطالبة المقاول', () => {
    const record = acceptanceFixture();
    const paper = acceptancePaper(printFixture(record.document), record, []);
    expect(paper.intro).toContain('رقم PC11-26-0001 بتاريخ 2026/12/05');
    expect(value(paper, 'فترة الضمان')).toBe('من 2026/12/20 إلى 2027/12/20');
    expect(paper.outside).toEqual([
      { label: 'المقاول', name: 'ممثل الشركة' },
      { label: 'مندوب مالك المشروع', name: '' },
    ]);
    const rejected = acceptanceFixture({ result: 3, warrantyStart: null, warrantyEnd: null });
    expect(
      value(acceptancePaper(printFixture(rejected.document), rejected, []), 'فترة الضمان'),
    ).toBeUndefined();
    const final = finalAcceptanceFixture();
    const last = acceptancePaper(printFixture(final.document), final, []);
    expect(value(last, 'رقم كتاب المطالبة (المقاول)')).toBe('77');
    expect(last.outside).toEqual([]);
  });

  it('كتاب الغرامة: أيامها ونسبتها ومبلغها بنص النموذج، وبلا مرجع قانوني', () => {
    const record = penaltyFixture();
    const paper = penaltyPaper(printFixture(record.document), record);
    const text = paperText(paper);
    expect(paper.letter!.to).toEqual(['إلى رئيس فرع الإشراف الهندسي']);
    expect(paper.letter!.copies).toContain('المالية');
    expect(text).toContain('كتاب رقم P06-26-0001 تاريخ 2026/12/01 الخاص بإنهاء أعمال مشروع');
    expect(text).toContain('0.1% عن كل يوم تأخير، وتتضاعف كل 15 يوماً');
    expect(paper.blocks[0].bullets!.map((x) => x.split(': ')[1])).toEqual([
      '147 يوماً',
      '21 يوماً',
      '45 يوماً',
      '81 يوماً',
    ]);
    expect(text).toContain('ولعدم اتخاذنا أي إجراء بخصوص إيقاف العقد');
    expect(text).toContain(
      'بنسبة 20% من القيمة الأكبر بين قيمة العقد (100,000 $) والكشوف النهائية (110,000 $)، أي مبلغ 22,000 $.',
    );
    expect(text).not.toMatch(/قانون|القرار|المادة/);
  });

  it('غرامة عقد بلا كتاب انتهاء (مفسوخ): لا تُنسب إلى كتاب، ولا يُقال إن العقد لم يُوقف', () => {
    const record = penaltyFixture({ statementsTotal: null, doublesEveryDays: null });
    const print = printFixture(record.document, { endOfWorksNumber: null, endOfWorksDate: null });
    const text = paperText(penaltyPaper(print, record));
    expect(text).toContain('استناداً إلى مشروع');
    expect(text).not.toContain('إيقاف العقد');
    expect(text).not.toContain('تتضاعف');
    expect(text).toContain('من قيمة العقد (100,000 $)، أي');
  });

  it('بطاقة التقييم: كل محورين متجاوران بمجموعيهما، والتصنيف والتوصية بين خياراتهما', () => {
    const record = evaluationFixture({ percent: 85, grade: 2, recommendation: 3 });
    const paper = evaluationPaper(printFixture(record.document), record);
    expect(value(paper, 'اسم المقاول')).toBe('شركة البناء');
    const t = table(paper);
    expect(t.head).toEqual(['1- جودة التنفيذ الفني', 'العلامة', '2- الملاءة المالية', 'العلامة']);
    expect(t.rows.map((r) => [r[1], r[2], r[3]])).toEqual([
      ['4', 'القدرة على تمويل الأعمال دون تعثر', ''],
      ['5', '', ''],
    ]);
    expect(t.foot).toEqual(['المجموع', '9', 'المجموع', '0']);
    const chosen = paper.blocks.flatMap((b) => b.checks ?? []).filter((x) => x.checked);
    expect(chosen.map((x) => x.text)).toEqual(['جيد جداً (80% – 89%)', 'تقليص حجم الأعمال']);
    expect(value(paper, 'النسبة المئوية من 100%')).toBe('85%');
    expect(paper.outside!.map((x) => x.name)).toEqual(['مهندس الموقع', '']);
  });

  it('اللجنة: من وقّع في النظام بتوقيعه، وغيره مربع باسمه؛ والمخالصات ليست بين المناصب', () => {
    const { document } = qualityFixture();
    const print = printFixture(document, {
      signatures: [
        printSignature(
          1,
          { kind: 2, role: null, userId: 54, signerName: 'مهندسة الجودة' },
          'data:x',
        ),
        printSignature(2, { isClearance: true, capacity: 'المالية' }),
        printSignature(3, { signerName: 'رئيس' }),
      ],
    });
    expect(memberSigners(print, document.members).map((s) => [s.name, s.image])).toEqual([
      ['مهندسة الجودة', 'data:x'],
      ['عضو من المالك', undefined],
    ]);
    expect(roleSigners(print).map((s) => s.label)).toEqual(['رئيس الفرع']);
  });

  it('خانتان في السطر، والعريضة وحدها', () => {
    const f = (label: string, wide = false) => ({ label, value: '', wide });
    const rows = fieldRows([f('أ'), f('ب'), f('ج'), f('د', true), f('هـ')]);
    expect(rows.map((r) => r.map((x) => x.label))).toEqual([['أ', 'ب'], ['ج'], ['د'], ['هـ']]);
  });
});
