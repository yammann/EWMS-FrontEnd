import { daysAr } from '@core/utils/arabic-count';
import { dayText } from '@core/utils/format';
import {
  SupervisionTender,
  SupervisionTenderCriterion,
  TenderPath,
  TenderPhase,
} from '../data-access/supervision.models';
import { amount, percent } from './supervision-format';

/** قسم من ورقة الإعلان */
export interface AnnouncementSection {
  title: string;
  lines: string[];
  table?: { head: string[]; rows: string[][] };
}

const day = (value: string | null) => dayText(value, '……………');
const moment = (value: string | null) =>
  value ? `${day(value)} الساعة \u2066${value.slice(11, 16)}\u2069` : '……………';

/** «إعلان مناقصة» للمسارين بمغلفات، و«طلب عرض سعر» للمباشر */
export const announcementTitle = (t: SupervisionTender) =>
  t.path === TenderPath.Direct ? 'إعلان طلب عرض سعر' : 'إعلان مناقصة';

function criteria(
  rows: SupervisionTenderCriterion[],
  pass: number | null,
  envelope: string,
): AnnouncementSection[] {
  if (!rows.length) return [];
  const total = rows.reduce((sum, c) => sum + c.maxScore, 0);
  return [
    {
      title: `محتويات ${envelope}`,
      lines: [
        pass === null
          ? `مجموع العلامات ${total}.`
          : `مجموع العلامات ${total}، والحد الأدنى للانتقال إلى ما بعده ${pass}.`,
      ],
      table: {
        head: ['البند', 'نوع البند', 'العلامة'],
        rows: rows.map((c) => [c.title, c.isMandatory ? 'ملزم' : 'غير ملزم', String(c.maxScore)]),
      },
    },
  ];
}

/**
 * نص الإعلان بترتيب نموذج قسم التعاقد، من طلب العملية وما سُجّل في إعلانها وحدهما. لا يُذكر قانون (قرار المستخدم)،
 * ولا ما يخص عملية بعينها مما لا يسجّله النظام.
 */
export function announcementSections(
  t: SupervisionTender,
  branchName: string,
): AnnouncementSection[] {
  const money = (value: number) => amount(value, t.currency);
  const terms = t.terms;
  const phase = (n: number) => t.criteria.filter((c) => c.phase === n);
  const penalty = [
    `غرامة تأخير ${percent(terms.dailyPenaltyPercent, 4)} من قيمة العقد عن كل يوم تأخير`,
    terms.penaltyDoublesEveryDays ? `، تتضاعف كل ${daysAr(terms.penaltyDoublesEveryDays)}` : '',
    `، بحد أقصى ${percent(terms.penaltyCapPercent)} من قيمته.`,
  ].join('');
  const sections: (AnnouncementSection | null)[] = [
    {
      title: 'الجهة المعلنة',
      lines: [
        `يعلن قسم التعاقد في ${branchName} عن حاجته للتعاقد لتنفيذ «${t.title}» في مشروع ${t.projectName}.`,
      ],
    },
    t.scope ? { title: 'نطاق الأعمال', lines: [t.scope] } : null,
    ...criteria(phase(TenderPhase.Documents), t.docsPassScore, 'مغلف الوثائق'),
    ...criteria(phase(TenderPhase.Technical), t.technicalPassScore, 'المغلف الفني'),
    {
      title: 'العرض المالي',
      lines: [
        t.items.length
          ? `أسعار إفرادية لبنود الأعمال المطروحة (${t.items.length})، بعملة ${t.currencyName}.`
          : `سعر إجمالي واحد للعمل كله، بعملة ${t.currencyName}.`,
        'مدة التنفيذ التي يلتزم بها العارض.',
        `تعهد بالتزام العارض بعرضه ${daysAr(t.offerValidityDays)} بعد انتهاء التقديم.`,
        t.initialGuaranteeAmount
          ? `تأمين أولي قيمته ${money(t.initialGuaranteeAmount)}.`
          : 'لا تأمين أولياً.',
      ],
    },
    { title: 'مدة التنفيذ', lines: [`${daysAr(t.maxDurationDays)} كحد أقصى من تاريخ المباشرة.`] },
    {
      title: 'الغرامات والضرائب والرسوم',
      lines: [
        penalty,
        'كل الضرائب والرسوم الناتجة عن التقدم للعرض أو التعاقد تقع على عاتق المتقدم.',
      ],
    },
    {
      title: 'الدفعات',
      lines: [
        ...(t.paymentTerms ? [t.paymentTerms] : []),
        `يُحتجز ${percent(terms.retentionPercent)} من قيمة كل كشف حتى الاستلام النهائي.`,
      ],
    },
    {
      title: 'التأمينات',
      lines: [
        ...(t.initialGuaranteeAmount
          ? [
              'تعاد التأمينات الأولية إلى العارضين غير الفائزين.',
              'يصادر التأمين الأولي إن لم يلتزم الفائز بعرضه.',
            ]
          : []),
        `التأمينات النهائية ${percent(terms.finalGuaranteePercent)} من قيمة العقد.`,
      ],
    },
    {
      title: 'فترة التقديم',
      lines: [`يبدأ التقديم: ${moment(t.opensAt)}`, `ينتهي التقديم: ${moment(t.closesAt)}`],
    },
    {
      title: 'طريقة التقديم',
      lines: [
        `تسلم العروض باليد حصراً${t.receivingPlace ? ` في ${t.receivingPlace}` : ''}.`,
        ...(t.inquiryContact
          ? [`للاستفسار والحصول على الشروط والمخططات: ${t.inquiryContact}`]
          : []),
      ],
    },
    {
      title: 'فض العروض',
      lines: [
        'تفض العروض لجنة تُشكَّل بقرار، في جلسة مغلقة، ويُنظَّم محضر بنتائجها.',
        'يُستبعد كل عرض لا يستوفي الشروط أو لا يبلغ حد النجاح.',
      ],
    },
    {
      title: 'أحكام عامة',
      lines: [
        'يحق للإدارة التعاقد على العمل كله أو جزء منه.',
        'يحق للإدارة إعادة الإعلان إن لم تصل إلى سعر مناسب.',
        'يحق للإدارة التفاوض مع أقل العروض سعراً أو أكثرها ملاءمة من الناحية الفنية دون أن يترتب عليها أي التزام.',
      ],
    },
  ];
  return sections.filter((s) => s !== null);
}
