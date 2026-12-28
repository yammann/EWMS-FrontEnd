import {
  acceptanceFixture,
  committeeMembers,
  finalAcceptanceFixture,
} from '../testing/acceptance-fixture';
import { evaluationFixture } from '../testing/evaluation-fixture';
import { handoverFixture } from '../testing/handover-fixture';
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
      of(penaltyFixture(), penaltyPaper),
      of(evaluationFixture(), evaluationPaper),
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

  it('كتاب الغرامة بأرقامه ومبلغه', () => {
    const record = penaltyFixture();
    const { rows, foot } = table(penaltyPaper(printFixture(record.document), record));
    expect(rows).toContainEqual(['أيام التأخير المحتسبة', '81']);
    expect(rows).toContainEqual(['النسبة المطبقة', '20% (بلغت السقف)']);
    expect(foot).toEqual(['مبلغ الغرامة', '22,000 $']);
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
