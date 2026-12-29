import { formatDate } from '@angular/common';
import { daysAr } from '@core/utils/arabic-count';
import {
  BidStatus,
  DocumentKind,
  DocumentStatus,
  SupervisionBid,
  SupervisionDocumentPrint,
  SupervisionTenderAward,
  SupervisionTenderPaper,
  SupervisionTenderSession,
  TenderPhase,
} from '../data-access/supervision.models';
import {
  Paper,
  PaperBlock,
  PaperField,
  PaperMember,
  PaperTable,
  day,
  field,
  placeFields,
  summaryBlock,
  wide,
} from './paper';
import { amount } from './supervision-format';

/** أوراق التعاقد: قرارا لجنتي الفض ومحضر الجلسة وكتاب الترسية وإخطارها، على شكل نماذج الفرع إلى أن تصل نماذجها */

const time = (value: string) => formatDate(value, 'yyyy/MM/dd HH:mm', 'en-US');
const named = (name: string, company: string | null) => (company ? `${name}، ${company}` : name);

/** العملية ومشروعها في رأس الورقة، ولا مقاول قبل العقد */
const tenderFields = (p: SupervisionDocumentPrint): PaperField[] => [
  field('رقم عملية التعاقد', p.document.tender?.number),
  field('أسلوب التعاقد', p.document.tender?.pathName),
  wide('موضوع العملية', p.document.tender?.title),
  ...placeFields(p),
];

const DUTIES: Record<number, string> = {
  [DocumentKind.TechnicalOpeningCommittee]:
    'فض مغلفات الوثائق والمغلفات الفنية في عمليات التعاقد، وتقييم العروض وفق معايير كل عملية، وتنظيم محضر بكل جلسة.',
  [DocumentKind.FinancialOpeningCommittee]:
    'فض المغلفات المالية في عمليات التعاقد، وترتيب العروض، والتوصية بالترسية أو بإعلان الفشل، وتنظيم محضر بكل جلسة.',
};

/** قرار تشكيل لجنة فض: يغطي عمليات الفرع كلها، فلا مشروع في رأسه */
export function openingCommitteePaper(p: SupervisionDocumentPrint): Paper {
  const d = p.document;
  return {
    title: d.kindName,
    fields: [field('نطاق العمل', 'كل عمليات الفرع'), field('تعمل اللجنة حتى', day(d.validUntil))],
    blocks: [
      {
        text: 'تقرر تشكيل لجنة مؤلفة من السادة:',
        table: {
          head: ['م', 'الاسم', 'الصفة'],
          rows: d.members.map((m, i) => [String(i + 1), m.name, m.roleName]),
        },
      },
      { title: 'مهمة اللجنة', text: DUTIES[d.kind] ?? '' },
      ...summaryBlock(p),
    ],
  };
}

/**
 * نتيجة العرض في مغلف الجلسة، لا حاله اليوم: من بلغ مرحلة بعدها اجتازها وإن انسحب أو لم يفز.
 * السبب لما وقع في هذه المرحلة وحدها.
 */
function resultIn(phase: number, b: SupervisionBid): [result: string, reason: string] {
  const reason = b.exclusionReason ?? '';
  const technical = phase === TenderPhase.Technical;
  const later = b.price !== null || (!technical && b.technicalScore !== null);
  if (b.status === BidStatus.Withdrawn && !later) return ['منسحب', reason];
  if (b.status === BidStatus.Received) return ['', ''];
  if (technical) {
    if (b.status === BidStatus.Qualified) return ['', ''];
    return b.status === BidStatus.TechnicallyFailed ? ['راسب فنياً', reason] : ['ناجح فنياً', ''];
  }
  return b.status === BidStatus.Excluded ? ['مستبعد', reason] : ['مؤهل', ''];
}

function bidsTable(s: SupervisionTenderSession, currency: number | null): PaperTable {
  const names = (b: SupervisionBid) => [
    String(b.sequence),
    named(b.contractorName, b.contractorCompany),
  ];
  if (s.phase !== TenderPhase.Financial) {
    const technical = s.phase === TenderPhase.Technical;
    return {
      head: ['رقم العرض', 'المقاول', 'العلامة', 'النتيجة', 'السبب'],
      rows: s.bids.map((b) => [
        ...names(b),
        String((technical ? b.technicalScore : b.docsScore) ?? ''),
        ...resultIn(s.phase, b),
      ]),
    };
  }
  const weighted = s.bids.some((b) => b.finalPercent !== null);
  const last = Number.MAX_SAFE_INTEGER;
  return {
    head: [
      'رقم العرض',
      'المقاول',
      'السعر',
      'المدة',
      ...(weighted ? ['الفني', 'المالي', 'النتيجة'] : []),
      'الترتيب',
    ],
    rows: [...s.bids]
      .sort((a, b) => (a.rank ?? last) - (b.rank ?? last))
      .map((b) => [
        ...names(b),
        b.price === null ? '' : amount(b.price, currency),
        b.durationDays === null ? '' : daysAr(b.durationDays),
        ...(weighted
          ? [b.technicalPercent, b.financialPercent, b.finalPercent].map((x) => String(x ?? ''))
          : []),
        String(b.rank ?? ''),
      ]),
  };
}

/** التوصية في محضر الجلسة المالية؛ فارغة ما لم تُكتب */
function recommendation(s: SupervisionTenderSession): PaperBlock[] {
  if (s.phase !== TenderPhase.Financial) return [];
  const vote = s.isUnanimous === null ? '' : s.isUnanimous ? '، بالإجماع' : '، بالأغلبية';
  const text = s.recommendedName
    ? `توصي اللجنة بالترسية على ${s.recommendedName}${vote}.`
    : s.document.summary
      ? `توصي اللجنة بإعلان فشل العملية${vote}.`
      : '';
  return [{ title: 'توصية اللجنة', text }];
}

/** محضر جلسة فض؛ currency من العملية، وnull لمن لا يراها */
export function sessionMinutesPaper(
  p: SupervisionDocumentPrint,
  s: SupervisionTenderSession,
  members: PaperMember[],
  currency: number | null = null,
): Paper {
  const yes = (value: boolean) => (value ? 'نعم' : 'لا');
  return {
    title: `محضر جلسة فض العروض (${s.phaseName})`,
    intro: `استناداً إلى قرار تشكيل اللجنة رقم ${s.committeeNumber} بتاريخ ${day(s.committeeDate)}، انعقدت الجلسة لعروض العملية المبينة أدناه:`,
    fields: [
      ...tenderFields(p),
      field('وقت الجلسة', time(s.heldAt)),
      field('مكانها', s.place),
      ...(s.observerName ? [wide('المراقب', s.observerName)] : []),
    ],
    blocks: [
      {
        title: 'إقرارات اللجنة',
        table: {
          head: ['الإقرار', 'النتيجة'],
          rows: [
            ['عدد المغلفات يطابق سجل الاستلام', yes(s.countMatches)],
            ['لا محروم من التعاقد بين العارضين', yes(s.noBanned)],
            ['لا قرابة بين أعضاء اللجنة والعارضين', yes(s.noKinship)],
          ],
        },
      },
      { title: 'نتائج العروض', table: bidsTable(s, currency) },
      ...recommendation(s),
      ...summaryBlock(p, 'ملخص المحضر'),
    ],
    members,
  };
}

const awardTerms = (a: SupervisionTenderAward): PaperField[] => [
  field('قيمة الترسية', amount(a.value, a.currency)),
  field('مدة التنفيذ', daysAr(a.durationDays)),
];

/** كتاب اعتماد الترسية، وتوقّعه لجنة جلسته المالية */
export function awardPaper(
  p: SupervisionDocumentPrint,
  a: SupervisionTenderAward,
  members: PaperMember[],
): Paper {
  const negotiated = a.offerPrice !== null && a.offerPrice !== a.value;
  return {
    title: p.document.kindName,
    intro: `استناداً إلى محضر الجلسة المالية رقم ${a.sessionNumber} المنعقدة في ${time(a.sessionHeldAt)}:`,
    fields: tenderFields(p),
    blocks: [
      {
        text: 'تقرر اعتماد ترسية العملية المبينة أعلاه كما يلي:',
        fields: [
          wide('الفائز', named(a.winnerName, a.winnerCompany)),
          ...awardTerms(a),
          ...(negotiated ? [wide('سعر العرض كما قُدّم', amount(a.offerPrice, a.currency))] : []),
          ...(a.reserveName ? [wide('الاحتياط إن اعتذر الفائز', a.reserveName)] : []),
        ],
      },
      ...summaryBlock(
        p,
        a.isRecommended ? 'ملاحظات إضافية' : 'سبب اختيار غير من أوصى به محضر الجلسة',
      ),
    ],
    members,
  };
}

/**
 * كتاب الترسية الذي يخطر به هذا الإخطار: آخر كتاب مؤرشف. أما إخطار فائز انسحب (بلا مهلة) فكتابه أقدم من ذلك،
 * فإن تعذّر الجزم به يبقى اسم الفائز فارغاً ولا يُطبع اسم غيره.
 */
export function awardOfNotice(
  { document: d }: SupervisionDocumentPrint,
  papers: readonly SupervisionTenderPaper[],
): number | null {
  const awards = papers
    .filter((x) => x.kind === DocumentKind.TenderAward && x.status === DocumentStatus.Archived)
    .sort((a, b) => a.documentId - b.documentId);
  if (d.status !== DocumentStatus.Archived || d.tender?.awardDeadline)
    return awards.at(-1)?.documentId ?? null;
  const before = awards.filter((x) => x.documentDate <= d.documentDate);
  return before.length === 1 ? before[0].documentId : null;
}

/** إخطار الفائز بالترسية ومهلته؛ award = null لمن لا يرى العملية، فيُكتب الاسم باليد */
export function noticePaper(p: SupervisionDocumentPrint, a: SupervisionTenderAward | null): Paper {
  return {
    title: p.document.kindName,
    intro: `إلى السادة: ${a ? named(a.winnerName, a.winnerCompany) : ''}`,
    fields: tenderFields(p),
    blocks: [
      {
        text: 'نحيطكم علماً بأنه تقررت ترسية العملية المبينة أعلاه عليكم وفق ما يلي:',
        fields: [
          field('كتاب اعتماد الترسية', a?.document.number),
          field('تاريخه', day(a?.document.documentDate)),
          ...(a ? awardTerms(a) : [field('قيمة الترسية', ''), field('مدة التنفيذ', '')]),
        ],
      },
      {
        text: `يُرجى مراجعتنا لاستكمال إجراءات التعاقد وتوقيع العقد في موعد أقصاه ${day(p.document.validUntil)}.`,
      },
      ...summaryBlock(p),
    ],
  };
}
