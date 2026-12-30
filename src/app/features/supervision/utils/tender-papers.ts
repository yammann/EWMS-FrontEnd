import { formatDate } from '@angular/common';
import { daysAr } from '@core/utils/arabic-count';
import { AR_WEEKDAYS, DAY_MS } from '@core/utils/format';
import {
  BidStatus,
  DocumentKind,
  DocumentStatus,
  SupervisionBid,
  SupervisionDocumentPrint,
  SupervisionTender,
  SupervisionTenderAward,
  SupervisionTenderPaper,
  SupervisionTenderSession,
  TenderPath,
  TenderPhase,
} from '../data-access/supervision.models';
import {
  COPIES,
  Paper,
  PaperLetter,
  PaperMember,
  PaperTable,
  day,
  field,
  placeOf,
  put,
  summaryBlock,
  toBranchHead,
} from './paper';
import { amount, percent } from './supervision-format';

/**
 * أوراق التعاقد: قرارا لجنتي الفض، ثم محضر الجلسة وكتاب الترسية وإخطارها بنص نماذج قسم التعاقد. ما في النموذج ولا
 * يسجّله النظام (تأشير رئيس اللجنة على العروض، والتحقق من نتائجها الحسابية) لا يُطبع: لا تقول الورقة ما لم يقرّ به أحد.
 */

const weekday = (value: string) =>
  `يوم ال${AR_WEEKDAYS[new Date(value).getDay()]} ${put(day(value))}`;
const named = (name: string, company: string | null) => (company ? `${name}، ${company}` : name);
const letter = (...to: string[]): PaperLetter => ({ to, from: 'قسم التعاقد', copies: COPIES });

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
    return b.status === BidStatus.TechnicallyFailed ? ['فشل', reason] : ['نجح', ''];
  }
  return b.status === BidStatus.Excluded ? ['مستبعد', reason] : ['مؤهل', ''];
}

/** عروض الجلسة: علاماتها ونتيجتها، أو أسعارها مرتبة في المالية؛ والرقم رقم العرض في سجل الاستلام */
function bidsTable(s: SupervisionTenderSession, currency: number | null): PaperTable {
  const names = (b: SupervisionBid) => [
    String(b.sequence),
    named(b.contractorName, b.contractorCompany),
  ];
  if (s.phase !== TenderPhase.Financial) {
    const technical = s.phase === TenderPhase.Technical;
    return {
      head: ['الرقم', 'العارض', technical ? 'الحالة الفنية' : 'الحالة', 'العلامة', 'ملاحظات'],
      rows: s.bids.map((b) => {
        const [result, reason] = resultIn(s.phase, b);
        return [
          ...names(b),
          result,
          String((technical ? b.technicalScore : b.docsScore) ?? ''),
          reason,
        ];
      }),
    };
  }
  const weighted = s.bids.some((b) => b.finalPercent !== null);
  const last = Number.MAX_SAFE_INTEGER;
  return {
    head: [
      'الرقم',
      'اسم المقاول',
      'السعر المقدم من قبله',
      'المدة اللازمة للتنفيذ',
      ...(weighted ? ['الفني', 'المالي', 'النتيجة'] : []),
      'ملاحظات',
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
        b.offerNotes ?? '',
      ]),
  };
}

/** ما أقرّت به اللجنة وما لم تقرّ به، وما يعرفه النظام من عملها */
function findings(s: SupervisionTenderSession, tender: SupervisionTender | null): string[] {
  const evaluated = s.bids.length > 0 && s.bids.every((b) => b.status !== BidStatus.Received);
  return [
    s.countMatches
      ? 'تم التحقق من العروض المتقدمة ومطابقة عددها مع العدد المسجل في محضر الاستلام.'
      : 'لم تقرّ اللجنة بمطابقة عدد العروض مع العدد المسجل في محضر الاستلام.',
    s.noBanned
      ? 'تم التحقق من عدم ورود أي من المتقدمين كمحرومين من التعاقد في وزارة الدفاع.'
      : 'لم تقرّ اللجنة بخلو المتقدمين من المحرومين من التعاقد.',
    s.noKinship
      ? 'تم التحقق من عدم وجود أي صلة قرابة بين أي من أعضاء اللجنة وأي من المتقدمين.'
      : 'لم تقرّ اللجنة بعدم وجود صلة قرابة بين أعضائها والمتقدمين.',
    ...(s.phase === TenderPhase.Financial && tender?.hasSecretValue
      ? ['تم استلام السعر المتوقع من قسم التسعير.']
      : []),
    ...(s.phase === TenderPhase.Documents && evaluated
      ? [
          'قامت اللجنة بالتحقق من اكتمال وثائق كل عارض واستيفائها للشروط المحددة في الدعوة للتعاقد، واستبعاد العروض غير المستوفية قبل الانتقال إلى المرحلة التالية.',
        ]
      : []),
  ];
}

/** التأمينات النهائية والتوصية في المحضر المالي؛ فارغة للكتابة باليد ما لم تُكتب */
function recommendation(s: SupervisionTenderSession, tender: SupervisionTender | null): string[] {
  const lowest = s.bids
    .filter((b) => b.price !== null)
    .reduce<SupervisionBid | null>((min, b) => (min && min.price! <= b.price! ? min : b), null);
  const ratio = lowest?.percentOfSecret ?? null;
  const guarantee =
    tender && lowest
      ? [
          `تُحدَّد قيمة التأمينات النهائية للمشروع بنسبة ${put(percent(tender.terms.finalGuaranteePercent))} اعتماداً على العرض المالي للعارض الأقل (${put(amount(lowest.price, tender.currency))})${ratio === null ? '' : `، ونسبة سعره إلى السعر المتوقع من قسم التسعير ${put(percent(ratio))}`}.`,
        ]
      : [];
  const vote =
    s.isUnanimous === null ? '(بالإجماع / بالأغلبية)' : s.isUnanimous ? 'بالإجماع' : 'بالأغلبية';
  const chosen = s.bids.find((b) => b.id === s.recommendedBidId);
  const price = chosen?.price == null ? '' : amount(chosen.price, tender?.currency);
  const duration = chosen?.durationDays == null ? '' : daysAr(chosen.durationDays);
  const advice =
    !s.recommendedName && s.document.summary
      ? 'بإعلان فشل المناقصة'
      : `بإرساء المشروع على العارض ${put(s.recommendedName)} بقيمة ${put(price)} ولمدة ${put(duration)}، مع استكمال التأمينات النهائية وإجراءات التعاقد وفق الأصول`;
  return [...guarantee, `بناءً على نتائج العروض المتقدمة توصي اللجنة ${vote} ${advice}.`];
}

/** محضر جلسة فض: لكل مغلف محضره، فيأخذ من النموذج ما يخص مرحلته؛ tender = null لمن لا يرى العملية */
export function sessionMinutesPaper(
  p: SupervisionDocumentPrint,
  s: SupervisionTenderSession,
  members: PaperMember[],
  tender: SupervisionTender | null = null,
): Paper {
  const d = p.document;
  const financial = s.phase === TenderPhase.Financial;
  const observer = s.observerName ? `، وبحضور ${put(s.observerName)} بصفة مراقب` : '';
  const names = members.map((m) => put(m.name)).join(' و');
  return {
    title: financial
      ? 'تقرير فض عروض والتوصية بالترسية على مقاول'
      : `تقرير فض عروض – ${s.phaseName}`,
    letter: letter(toBranchHead(p)),
    fields: [],
    blocks: [
      {
        text: 'بناءً على:',
        steps: [
          `كتاب التكليف (قرار تشكيل اللجنة) رقم ${put(s.committeeNumber)} تاريخ ${put(day(s.committeeDate))}`,
          `أمر التنفيذ رقم ${put(p.executionOrderNumber)} تاريخ ${put(day(p.executionOrderDate))}`,
          ...(d.tender?.path === TenderPath.Direct
            ? []
            : [`إعلان المناقصة (عرض السعر) رقم ${put(tender?.announcementNumber)}`]),
        ],
      },
      {
        text: `اجتمعت اللجنة المكونة من ${names || put('')}${observer}، وذلك في ${weekday(s.heldAt)} الساعة ${put(formatDate(s.heldAt, 'HH:mm', 'en-US'))} في ${put(s.place)} من ${p.branchName}، لفض العروض المتقدمة لعملية التعاقد رقم ${put(d.tender?.number)} (${put(d.tender?.title)}) في مشروع ${put(d.projectName)}.`,
        bullets: findings(s, tender),
      },
      {
        text: financial
          ? 'تم فض العروض المالية المقبولة، وكانت النتائج كالتالي:'
          : 'وكانت النتائج كالتالي:',
        table: bidsTable(s, tender?.currency ?? null),
      },
      ...(financial ? [{ bullets: recommendation(s, tender) }] : []),
      ...summaryBlock(p, 'أسباب اللجنة وملاحظاتها'),
      { text: `رفع التقرير إلى رئيس ${p.branchName}.` },
    ],
    members,
  };
}

/** كتاب اعتماد الترسية، وتوقّعه لجنة جلسته المالية؛ session = null لمن لا يرى محضرها، فيُطبع بلا جدول النتائج */
export function awardPaper(
  p: SupervisionDocumentPrint,
  a: SupervisionTenderAward,
  members: PaperMember[],
  session: SupervisionTenderSession | null,
): Paper {
  const d = p.document;
  const negotiated =
    a.offerPrice !== null && a.offerPrice !== a.value
      ? ` (وسعر عرضه ${put(amount(a.offerPrice, a.currency))})`
      : '';
  const reserve = a.reserveName
    ? `، وفي حال الاعتذار يتم الانتقال إلى المقاول التالي ${put(a.reserveName)}`
    : '';
  return {
    title: 'تقرير اعتماد عقد مقاول',
    letter: letter(toBranchHead(p)),
    fields: [],
    blocks: [
      {
        text: `بعد كتاب أمر التنفيذ رقم ${put(p.executionOrderNumber)} الخاص بأعمال ${put(d.tender?.title)} في (${put(placeOf(p))}) رقم مشروع / ${put(d.projectCode)} /`,
      },
      {
        text: `تم اجتماع لجنة المناقصة ${weekday(a.sessionHeldAt)}، محضر رقم ${put(a.sessionNumber)}${session ? '، وكانت النتائج كالتالي:' : '.'}`,
        ...(session ? { table: bidsTable(session, a.currency) } : {}),
      },
      {
        text: `تم الاتفاق على الاعتماد على ${put(named(a.winnerName, a.winnerCompany))} بقيمة ${put(amount(a.value, a.currency))}${negotiated} ولمدة ${put(daysAr(a.durationDays))}${reserve}.`,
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

/** «14 يوماً من تاريخ الكتاب (حتى 2027/02/05)» */
function deadline({ document: d }: SupervisionDocumentPrint): string {
  if (!d.validUntil) return `${put('')} من تاريخ الكتاب`;
  const at = (value: string) => Date.parse(value.slice(0, 10));
  const days = Math.round((at(d.validUntil) - at(d.documentDate)) / DAY_MS);
  return `${put(daysAr(days))} من تاريخ الكتاب (حتى ${put(day(d.validUntil))})`;
}

/** إخطار الفائز بالترسية ومهلته؛ award = null لمن لا يرى العملية، فيُكتب الاسم والقيمة باليد */
export function noticePaper(p: SupervisionDocumentPrint, a: SupervisionTenderAward | null): Paper {
  const d = p.document;
  const negotiated = a && a.offerPrice !== null && a.offerPrice !== a.value;
  const reference = `كتاب اعتماد مقاول رقم ${put(a?.document.number)} تاريخ ${put(day(a?.document.documentDate))}`;
  return {
    title: 'إخطار بالترسية والدعوة لاستكمال إجراءات التعاقد',
    letter: letter(
      `موجه لعناية: السيد / السادة ${put(a && named(a.winnerName, a.winnerCompany))}`,
      'الموضوع: إخطار بترسية المشروع والدعوة لاستكمال إجراءات التعاقد',
      `الاتفاقية المرجعية: ${reference}`,
    ),
    fields: [],
    blocks: [
      {
        text: `يسرنا في قسم التعاقد في ${p.branchName} – إدارة الإنشاءات العسكرية، وبعد الانتهاء من إجراءات فض العروض المتقدمة لمشروع ${put(d.projectName)} (${put(d.tender?.title)})، أن نبلغكم بترسية المشروع على شركتكم وفقاً للعرض المتقدم من قبلكم${negotiated ? ' وما تم التفاوض عليه' : ''}، وذلك بالقيمة الإجمالية ${put(a && amount(a.value, a.currency))} والمدة التعاقدية ${put(a && daysAr(a.durationDays))}.`,
      },
      {
        text: `يرجى مراجعة قسم التعاقد خلال مدة أقصاها ${deadline(p)} لاستكمال الإجراءات التالية:`,
        steps: [
          'تقديم التأمينات النهائية.',
          'تقديم الوثائق النظامية المطلوبة.',
          'توقيع العقد.',
          'استكمال أي متطلبات أخرى نص عليها دفتر الشروط.',
        ],
      },
      {
        text: 'يعتبر هذا الكتاب إشعاراً رسمياً بالترسية، ولا يعد بحد ذاته أمراً بالمباشرة، إذ تصدر المباشرة بموجب أمر مستقل بعد استكمال جميع الإجراءات التعاقدية.',
      },
      {
        text: 'وفي حال عدم استكمال الإجراءات ضمن المدة المحددة دون عذر تقبله الإدارة، تحتفظ إدارة الإنشاءات العسكرية بحقها في اتخاذ الإجراءات المنصوص عليها في العقد ودفتر الشروط، بما في ذلك مصادرة التأمينات الأولية والرجوع إلى العارض الاحتياط أو إعادة إجراءات التعاقد وفق الأصول.',
      },
      ...summaryBlock(p),
      { text: 'وتفضلوا بقبول فائق الاحترام.' },
    ],
  };
}
