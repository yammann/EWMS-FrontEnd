import { daysAr } from '@core/utils/arabic-count';
import {
  SupervisionContractAnnex,
  SupervisionContractChange,
  SupervisionDocumentPrint,
  SupervisionWarning,
} from '../data-access/supervision.models';
import { contractLabel } from './contract-picker';
import {
  COPIES,
  Paper,
  PaperBlock,
  day,
  field,
  projectFields,
  put,
  summaryBlock,
  wide,
} from './paper';
import { amount, quantity } from './supervision-format';

/** أوراق أمر التغيير وملحق العقد وإنذار المقاول؛ لا نموذج ورقياً لها بعد، ولا مرجع قانونياً عليها */

const signed = (value: number, text: string) => `${value > 0 ? '+' : value < 0 ? '−' : ''}${text}`;

const contractFields = (p: SupervisionDocumentPrint) => {
  const c = p.document.contract;
  return [...projectFields(p), field('العقد', c ? contractLabel(c) : '')];
};

/** قيمة العقد ومدته وإنجازه قبل الأمر وبعده، وبنوده */
function effect(r: SupervisionContractChange): PaperBlock[] {
  const money = (value: number) => amount(value, r.currency);
  return [
    {
      title: 'أثر التغيير على العقد',
      table: {
        head: ['', 'قبل الأمر', 'التغيير', 'بعد الأمر'],
        rows: [
          [
            'قيمة العقد',
            money(r.valueBefore),
            r.valueChange ? signed(r.valueChange, money(Math.abs(r.valueChange))) : '—',
            money(r.valueAfter),
          ],
          [
            'مدة العقد',
            daysAr(r.durationBefore),
            r.extensionDays ? signed(r.extensionDays, daysAr(Math.abs(r.extensionDays))) : '—',
            daysAr(r.durationAfter),
          ],
          ...(r.plannedEndAfter
            ? [['تاريخ الإنجاز', day(r.plannedEndBefore), '', day(r.plannedEndAfter)]]
            : []),
        ],
      },
    },
    ...(r.justifiedDays
      ? [{ text: `أيام التأخير المبررة عدا أيام الجمعة: ${daysAr(r.justifiedDays)}.` }]
      : []),
    ...(r.lines.length
      ? [
          {
            title: 'البنود',
            table: {
              head: [
                'الكود',
                'وصف العمل',
                'الوحدة',
                'الكمية قبله',
                'التغيير',
                'بعده',
                'السعر',
                'أثره على القيمة',
              ],
              rows: r.lines.map((l) => [
                l.code,
                l.isNew ? `${l.description} (بند جديد: ${l.priceReason ?? ''})` : l.description,
                l.unit,
                quantity(l.quantityBefore),
                signed(l.quantityChange, quantity(Math.abs(l.quantityChange))),
                quantity(l.quantityAfter),
                money(l.unitPrice),
                signed(l.valueChange, money(Math.abs(l.valueChange))),
              ]),
            },
          },
        ]
      : []),
  ];
}

const exceptional = (r: SupervisionContractChange): PaperBlock[] =>
  r.exceptionalDecision
    ? [
        {
          title: 'القرار الاستثنائي بتجاوز الحد',
          text: `${r.exceptionalDecision}. ${r.exceptionalReason ?? ''}`,
        },
      ]
    : [];

export function changePaper(p: SupervisionDocumentPrint, r: SupervisionContractChange): Paper {
  return {
    title: 'أمر تغيير',
    fields: [
      ...contractFields(p),
      field('جهة الطلب', r.requestedByName),
      field('رقم الأمر في العقد', r.sequence),
      wide('سبب التغيير', r.reason),
    ],
    blocks: [...effect(r), ...exceptional(r), ...summaryBlock(p)],
  };
}

export function annexPaper(p: SupervisionDocumentPrint, r: SupervisionContractAnnex): Paper {
  const c = r.change;
  return {
    title: 'ملحق عقد',
    intro: `ملحق بالعقد المبين أدناه، صادر عن أمر التغيير رقم ${put(c.document.number)} تاريخ ${put(day(c.document.documentDate))}.`,
    fields: [
      ...contractFields(p),
      field('جهة الطلب', c.requestedByName),
      wide('سبب التغيير', c.reason),
    ],
    blocks: [
      ...(p.document.summary ? [{ title: 'نص الملحق', text: p.document.summary }] : []),
      ...effect(c),
      ...exceptional(c),
      { text: 'وتبقى سائر شروط العقد على حالها.' },
    ],
    outside: [{ label: 'المقاول', name: p.document.contract?.contractorName ?? '' }],
  };
}

export function warningPaper(p: SupervisionDocumentPrint, r: SupervisionWarning): Paper {
  const c = p.document.contract;
  return {
    title: 'إنذار',
    letter: {
      to: [
        `إلى المقاول: ${put(c?.contractorName)}`,
        `الموضوع: ${r.reasonName}`,
        `المرجع: العقد ${put(c && contractLabel(c))}، مشروع ${put(p.document.projectName)}`,
      ],
      from: 'قسم التعاقد',
      copies: COPIES,
    },
    fields: [],
    blocks: [
      {
        text: `نوجه إليكم هذا الإنذار رقم ${put(String(r.sequence))} على العقد المذكور بسبب: ${put(r.reasonName)}.`,
      },
      ...(p.document.summary ? [{ text: p.document.summary }] : []),
      { title: 'المطلوب', text: r.requiredAction },
      { text: `وذلك في مهلة أقصاها ${put(day(r.deadline))}.` },
      { text: 'وتفضلوا بقبول الاحترام.' },
    ],
  };
}
