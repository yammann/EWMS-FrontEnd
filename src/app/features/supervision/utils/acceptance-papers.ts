import { daysAr, monthsAr } from '@core/utils/arabic-count';
import {
  DocumentKind,
  SupervisionAcceptance,
  SupervisionDocumentPrint,
  SupervisionEvaluation,
  SupervisionInvestmentHandover,
  SupervisionMaterialReport,
  SupervisionPenalty,
  SupervisionPriceMatch,
  SupervisionQualityReport,
  SupervisionQuantityReport,
} from '../data-access/supervision.models';
import { contractLabel } from './contract-picker';
import { NetPipe } from './net-adjustment';
import {
  Paper,
  PaperField,
  PaperMember,
  day,
  endOfWorksFields,
  field,
  period,
  projectFields,
  summaryBlock,
  wide,
} from './paper';
import { amount, percent, quantity } from './supervision-format';

/** أوراق وثائق الاستلام بخاناتها ونصوصها كما في نماذج الفرع (PC_01 إلى PC_06، وكتاب الغرامة، وبطاقة التقييم) */

const INSPECTED =
  'قامت اللجنة بالكشف على أعمال المشروع والتحقق من حالة الأعمال المنفذة، وكانت نتيجة الكشف كما يلي:';
const net = new NetPipe();

/** مرحلة العقد يوم الوثيقة: حالة اليوم تتقدم بعدها، فمن بعد كتاب الانتهاء «انتهت الأعمال» أياً كان ما تلاها */
const stageThen = ({ document: d, endOfWorksDate }: SupervisionDocumentPrint) =>
  endOfWorksDate && day(d.documentDate) >= day(endOfWorksDate)
    ? 'انتهت الأعمال'
    : d.contract?.statusName;

/** تاريخا المباشرة والانتهاء والمدة ومرحلة العقد */
const scheduleFields = (p: SupervisionDocumentPrint): PaperField[] => {
  const c = p.document.contract;
  return [
    field('تاريخ المباشرة بالأعمال', day(c?.commencementDate)),
    field('المدة العقدية للمشروع', c ? daysAr(c.durationDays) : ''),
    field('تاريخ الانتهاء العقدي للمشروع', day(c?.plannedEndDate)),
    field('مرحلة المشروع', stageThen(p)),
  ];
};

/** PC_01_01 وPC_06_01: قرار تشكيل لجنة استلام بأعضائها ومهمتها */
export function committeePaper(p: SupervisionDocumentPrint): Paper {
  const final = p.document.kind === DocumentKind.FinalCommittee;
  const record = final ? 'محضر الاستلام النهائي' : 'محضر الاستلام المؤقت';
  return {
    title: final ? 'قرار تشكيل لجنة الاستلام النهائي للمشروع' : 'قرار تشكيل لجنة استلام للمشروع',
    fields: [...projectFields(p), ...endOfWorksFields(p)],
    blocks: [
      {
        text: 'استناداً إلى كتاب انتهاء الأعمال الخاص بالمشروع المذكور أعلاه، تقرر تشكيل لجنة فنية للاستلام مؤلفة من السادة:',
        table: {
          head: ['م', 'الاسم', 'الصفة'],
          rows: p.document.members.map((m, i) => [String(i + 1), m.name, m.roleName]),
        },
      },
      {
        title: 'مهمة اللجنة',
        text: [
          'الكشف على أعمال المشروع المذكور أعلاه، والتحقق من سلامة الأعمال المنفذة ومدى مطابقتها للمواصفات الفنية ووثائق العقد، والتأكد من معالجة جميع الملاحظات الفنية إن وجدت، وعدم وجود عيوب أو ملاحظات تستوجب المعالجة.',
          `وعلى اللجنة تنظيم ${record} لأعمال المشروع، متضمناً نتائج الكشف والملاحظات والتوصيات، ورفعه إلى الأقسام ذات الصلة لاستكمال الإجراءات اللازمة.`,
        ].join('\n'),
      },
      ...summaryBlock(p),
    ],
  };
}

/** PC_02_02: تقرير لجنة الجودة */
export function qualityPaper(p: SupervisionDocumentPrint, r: SupervisionQualityReport): Paper {
  const c = p.document.contract;
  const findings = new Map(r.findings.map((f) => [f.id, f]));
  const linked = new Set(r.checks.map((x) => x.findingId));
  const rows = [
    ...r.checks.map((x) => ({ x, f: findings.get(x.findingId ?? 0) })),
    ...r.findings.filter((f) => !linked.has(f.id)).map((f) => ({ x: null, f })),
  ];
  return {
    title: 'تقرير لجنة الجودة',
    intro: 'استناداً إلى متطلبات ضبط جودة تنفيذ الأعمال في المشروع ذي المعلومات المبينة أدناه:',
    fields: [
      ...projectFields(p),
      ...scheduleFields(p),
      field('تاريخ الزيارة الميدانية', day(r.visitedAt)),
      field('فترة الأعمال في المشروع', period(c?.commencementDate, c?.actualEndDate)),
    ],
    blocks: [
      {
        title: 'نتائج الفحص الميداني',
        table: {
          head: [
            'م',
            'كود البند',
            'البند',
            'العنصر / الموقع',
            'التقييم',
            'الإجراء التصحيحي المطلوب',
            'تاريخ استحقاق المعالجة',
          ],
          rows: rows.map(({ x, f }, i) => [
            String(i + 1),
            x?.contractItemCode ?? f?.contractItemCode ?? '',
            x?.subject ?? f?.description ?? '',
            f?.location ?? '',
            x?.resultName ?? 'ملاحظة',
            f?.correctiveAction ?? '',
            day(f?.dueDate),
          ]),
        },
      },
      ...(r.followUps.length
        ? [
            {
              title: 'متابعة ملاحظات سابقة',
              table: {
                head: ['المرجع', 'الملاحظة', 'المعالجة المنفذة', 'النتيجة', 'الموعد'],
                rows: r.followUps.map((x) => [
                  String(x.refNumber),
                  x.description,
                  x.treatment ?? '',
                  x.resultName,
                  day(x.dueDate),
                ]),
              },
            },
          ]
        : []),
      {
        title: 'المراجع المتعلقة بالعقد / المشروع التي جرى التحقق منها',
        references: r.checkedReferences,
      },
      { title: 'التوصيات', text: r.recommendations ?? '' },
      ...summaryBlock(p),
      {
        photos: r.findings.map((f) => ({
          findingId: f.id,
          item: f.description,
          action: f.correctiveAction ?? '',
        })),
      },
    ],
    members: p.document.members,
  };
}

/** PC_03_02: محضر حصر الكميات الفعلية */
export function surveyPaper(p: SupervisionDocumentPrint, r: SupervisionQuantityReport): Paper {
  const written = (value: number | null) => (value === null ? '' : quantity(value));
  return {
    title: 'محضر حصر الكميات الفعلية للمشروع',
    intro:
      'إلى قسم المقايسات والتسعير، نحيطكم علماً بانتهاء أعمال المسح والقياسات الميدانية الخاصة بالمشروع المبين أدناه:',
    fields: [
      ...projectFields(p),
      ...scheduleFields(p),
      wide('الفترة الزمنية المعتمدة لحصر الكميات', period(r.periodFrom, r.periodTo)),
    ],
    blocks: [
      {
        text: 'ونرفق إليكم بيان الكميات المقاسة الناتجة عن أعمال القياس الميداني، لإجراء المطابقة واستكمال ما يلزم من إجراءات.',
        table: {
          head: [
            'كود البند',
            'البند / وصف العمل',
            'الوحدة',
            'الكمية المقاسة (فريق المساحة)',
            'الكمية المرفوعة (المقاول)',
            'الفارق في الكميات',
            'ملاحظات',
          ],
          rows: r.lines.map((l) => [
            l.code,
            l.description,
            l.unit,
            written(l.surveyQuantity),
            written(l.contractorQuantity),
            l.surveyQuantity === null || l.contractorQuantity === null
              ? ''
              : quantity(l.surveyQuantity - l.contractorQuantity),
            l.note ?? '',
          ]),
        },
      },
      ...summaryBlock(p),
    ],
    members: p.document.members,
  };
}

/** PC_04_01: مطابقة الكميات والكشوف المالية */
export function priceMatchPaper(p: SupervisionDocumentPrint, r: SupervisionPriceMatch): Paper {
  const c = p.document.contract;
  const word = (value: number) => (value < 0 ? 'حسم' : value > 0 ? 'إضافة' : '');
  return {
    title: 'تقرير مطابقة الأعمال المنفذة',
    fields: [
      ...projectFields(p),
      ...endOfWorksFields(p),
      field('رقم الكشف المالي النهائي', r.finalStatementNumber),
      field('تاريخ الكشف النهائي', day(r.finalStatementDate)),
      field('رقم تقرير الكميات المعتمد', r.quantityReportNumber),
      field('تاريخ التقرير', day(r.quantityReportDate)),
      field('القياس الميداني حتى', day(r.measuredTo)),
      field('فترة الأعمال', period(c?.commencementDate, c?.actualEndDate)),
    ],
    blocks: [
      {
        title: 'مطابقة الكميات والتقييم المالي',
        table: {
          head: [
            'كود البند',
            'البند',
            'الوحدة',
            'الكمية الإجمالية في الكشوف',
            'الكمية المعتمدة ميدانياً',
            'الفرق',
            'السعر الإفرادي',
            'السعر الإجمالي',
            'الملاحظات (حسم / إضافة)',
          ],
          rows: r.lines.map((l) => [
            l.code,
            l.description,
            l.unit,
            quantity(l.statementsQuantity),
            quantity(l.approvedQuantity),
            quantity(l.difference),
            amount(l.unitPrice),
            amount(Math.abs(l.differenceValue)),
            [word(l.differenceValue), l.note].filter(Boolean).join('، '),
          ]),
        },
      },
      {
        title: 'الخلاصة المالية ونتيجة المطابقة',
        fields: [
          field('إجمالي تكاليف المشروع', amount(r.approvedTotal, r.currency)),
          field('عدد الكشوف المالية', r.statementsCount),
          field('إجمالي المبلغ المتوجب إضافته للمقاول', amount(r.toAdd, r.currency)),
          field('إجمالي المبلغ المتوجب حسمه من المقاول', amount(r.toDeduct, r.currency)),
          wide('صافي قيمة التعديل المالي', net.transform(r.net, r.currency)),
        ],
      },
      ...summaryBlock(p, 'الملاحظات'),
    ],
  };
}

/** PC_04_02: مطابقة مواد المستودع */
export function materialPaper(p: SupervisionDocumentPrint, r: SupervisionMaterialReport): Paper {
  return {
    title: 'تقرير مطابقة مواد المستودع',
    fields: [
      ...projectFields(p),
      ...endOfWorksFields(p),
      wide('المستودع', r.warehouseName),
      field('مستلم المواد', r.receivedByName),
      field('تاريخ الاستلام', day(r.receivedDate)),
      field('رقم تقرير إجمالي المواد المسحوبة من المستودع', r.withdrawalReportNumber),
      field('تاريخه', day(r.withdrawalReportDate)),
      field('رقم تقرير لجنة رقابة المستودع', r.controlReportNumber),
      field('تاريخه', day(r.controlReportDate)),
      field('رقم تقرير الكميات المعتمد', r.quantityReportNumber),
      field('تاريخ التقرير', day(r.quantityReportDate)),
    ],
    blocks: [
      {
        title: 'مطابقة حركة المواد والاستخدام الميداني (الكميات)',
        table: {
          head: [
            'كود المادة',
            'المادة',
            'الوحدة',
            'المسحوبة من المستودع',
            'المنفذة',
            'المعادة',
            'الفرق في الكمية',
            'السعر الإفرادي',
            'السعر الإجمالي',
            'الإجراء المقترح',
          ],
          rows: r.lines.map((l) => [
            l.materialCode ?? '',
            l.material,
            l.unit,
            quantity(l.withdrawnQuantity),
            quantity(l.executedQuantity),
            quantity(l.returnedQuantity),
            quantity(l.differenceQuantity),
            l.unitPrice === null ? '' : amount(l.unitPrice),
            l.differenceValue === null ? '' : amount(l.differenceValue),
            l.proposedAction ?? '',
          ]),
          foot: ['مجموع قيم الفروق', amount(r.differencesValue)],
        },
      },
      ...summaryBlock(p, 'ملاحظات'),
    ],
  };
}

/** PC_01_02 وPC_06_02: محضرا الاستلام المؤقت والنهائي؛ أعضاء اللجنة من قرار تشكيلها */
export function acceptancePaper(
  p: SupervisionDocumentPrint,
  r: SupervisionAcceptance,
  members: PaperMember[],
): Paper {
  const final = p.document.kind === DocumentKind.FinalAcceptance;
  const kind = final ? 'النهائي' : 'المؤقت';
  const warranty = [
    field('مدة فترة الضمان', monthsAr(r.warrantyMonths)),
    field('فترة الضمان', period(r.warrantyStart, r.warrantyEnd)),
  ];
  return {
    title: final
      ? 'محضر الاستلام النهائي للمشروع'
      : 'محضر الاستلام المؤقت للمشروع مع مخالصات الأقسام ذات الصلة',
    intro: `استناداً إلى قرار تشكيل لجنة الاستلام ${kind} رقم ${r.committeeNumber} بتاريخ ${day(r.committeeDate)}:`,
    fields: [
      ...projectFields(p),
      ...endOfWorksFields(p),
      ...(final
        ? [
            field('رقم محضر الاستلام المؤقت', r.provisionalNumber),
            field('تاريخ الاستلام المؤقت', day(r.provisionalDate)),
            field('رقم كتاب المطالبة (المقاول)', r.claimNumber),
            field('تاريخه', day(r.claimDate)),
            ...warranty,
          ]
        : [
            field('رقم قرار تشكيل لجنة الاستلام المؤقت', r.committeeNumber),
            field('تاريخ القرار', day(r.committeeDate)),
            ...(r.warrantyEnd ? warranty : []),
          ]),
    ],
    blocks: [
      {
        title: `نتيجة الكشف والاستلام ${kind}`,
        text: INSPECTED,
        fields: [field('يوم الكشف', day(r.inspectionDate)), field('قرار اللجنة', r.resultName)],
      },
      { title: `ملاحظات وقرار لجنة الاستلام ${kind}`, text: r.committeeNotes ?? '' },
      ...summaryBlock(p),
    ],
    members,
    outside: final
      ? []
      : [
          { label: 'المقاول', name: r.contractorSignerName ?? '' },
          { label: 'مندوب مالك المشروع', name: r.ownerDelegateName ?? '' },
        ],
  };
}

/** PC_05: محضر تسليم أعمال منفذة جاهزة للاستثمار */
export function handoverPaper(
  p: SupervisionDocumentPrint,
  r: SupervisionInvestmentHandover,
): Paper {
  const c = p.document.contract;
  const works = r.works
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  return {
    title: `محضر تسليم أعمال منفذة جاهزة للاستثمار (${r.isFinal ? 'نهائي' : 'مرحلي'})`,
    intro: 'بعد إنجاز كافة الأعمال التنفيذية المتعلقة بالمشروع المذكور أدناه:',
    fields: [
      ...projectFields(p),
      field('تاريخ مباشرة المشروع', day(c?.commencementDate)),
      field('تاريخ إنجاز المشروع', day(c?.actualEndDate)),
    ],
    blocks: [
      {
        title: 'وبحضور ممثلي الجهة المسلّمة والجهة المستفيدة',
        fields: [
          field('عن الجهة المسلّمة', r.delivererName),
          field('الصفة', r.delivererTitle),
          field('عن الجهة المستفيدة (المستلمة)', r.receiverName),
          field('الصفة', r.receiverTitle),
        ],
      },
      {
        title: 'وفق الأعمال المبينة أدناه',
        table: {
          head: ['م', 'بيان الأعمال المنفذة'],
          rows: works.map((work, i) => [String(i + 1), work]),
        },
      },
      { title: 'الملاحظات وحالة الأعمال عند التسليم', text: r.condition ?? '' },
      ...summaryBlock(p),
      {
        text: 'بعد المعاينة، تم تسليم واستلام المشروع والأعمال المبينة أعلاه بالحالة الموضحة في هذا المحضر، مع حفظ أي التزامات تعاقدية أو فنية قائمة بموجب وثائق العقد ومحاضر الاستلام والضمان ذات الصلة.',
      },
    ],
    outside: [
      { label: 'المُسلِّم', name: r.delivererName ?? '' },
      { label: 'المُستلِم', name: r.receiverName ?? '' },
    ],
  };
}

/** كتاب الغرامة: على شكل نماذج الفرع إلى أن يصل نموذجه، وبلا مرجع قانوني */
export function penaltyPaper(p: SupervisionDocumentPrint, r: SupervisionPenalty): Paper {
  const c = p.document.contract;
  return {
    title: 'كتاب غرامة تأخير',
    fields: [
      ...projectFields(p),
      field('العقد', c ? contractLabel(c) : ''),
      field('تاريخ العقد', day(c?.contractDate)),
      field('تاريخ الانتهاء العقدي', day(r.delayFrom)),
      field('آخر يوم في التأخير', day(r.delayTo)),
    ],
    blocks: [
      {
        text: 'تأخر المقاول عن الموعد التعاقدي لإنجاز أعمال العقد المبين أعلاه، وحُسبت غرامة التأخير كما يلي:',
        table: {
          head: ['البيان', 'القيمة'],
          rows: [
            ['الأيام التقويمية بين الموعدين', String(r.calendarDays)],
            ['أيام الجمعة', String(r.fridayDays)],
            ['الأيام المبررة', String(r.justifiedDays)],
            ['أيام التأخير المحتسبة', String(r.effectiveDays)],
            ['نسبة الغرامة عن اليوم الواحد', percent(r.dailyPercent, 4)],
            ...(r.doublesEveryDays ? [['تتضاعف النسبة كل', daysAr(r.doublesEveryDays)]] : []),
            ['سقف الغرامة', percent(r.capPercent)],
            ['النسبة المطبقة', percent(r.appliedPercent, 4) + (r.isCapped ? ' (بلغت السقف)' : '')],
            ['قيمة العقد', amount(r.contractValue, r.currency)],
            ...(r.statementsTotal === null
              ? []
              : [['مجموع الكشوف النهائية', amount(r.statementsTotal, r.currency)]]),
            ['المبلغ الذي تُحسب منه', amount(r.baseAmount, r.currency)],
          ],
          foot: ['مبلغ الغرامة', amount(r.amount, r.currency)],
        },
      },
      ...summaryBlock(p),
    ],
  };
}

/** بطاقة تقييم المقاول: على شكل نماذج الفرع إلى أن يصل نموذجها */
export function evaluationPaper(p: SupervisionDocumentPrint, r: SupervisionEvaluation): Paper {
  const c = p.document.contract;
  return {
    title: 'بطاقة تقييم مقاول',
    fields: [
      ...projectFields(p),
      field('العقد', c ? contractLabel(c) : ''),
      field('تاريخ التقييم', day(p.document.documentDate)),
      field('مهندس الموقع', r.siteEngineerName),
      field('المهندس المشرف', r.supervisingEngineerName),
    ],
    blocks: [
      {
        title: 'علامات البنود (من 5 لكل بند)',
        table: {
          head: ['م', 'البند', 'العلامة'],
          rows: r.axes.flatMap((axis) => [
            [`${axis.number}. ${axis.title} (${axis.total} من ${axis.maxTotal})`],
            ...axis.criteria.map((x, i) => [
              `${axis.number}-${i + 1}`,
              x.text,
              x.score === null ? '' : String(x.score),
            ]),
          ]),
        },
      },
      {
        title: 'النتيجة',
        fields: [
          field('المجموع', `${r.total} من ${r.maxTotal}`),
          field('النسبة', r.percent === null ? '' : percent(r.percent)),
          field('التصنيف', r.gradeName),
          field('التوصية بشأن التعاقد', r.recommendationName),
        ],
      },
      ...summaryBlock(p, 'ملاحظات'),
    ],
  };
}
