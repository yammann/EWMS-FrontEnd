import {
  SupervisionAcceptanceProgress,
  SupervisionAcceptanceStep,
  SupervisionDocumentContract,
} from '../data-access/supervision.models';

const KINDS: [number, string, string | null][] = [
  [8, 'كتاب انتهاء الأعمال', 'P_06'],
  [40, 'قرار لجنة الاستلام المؤقت', 'PC_01_01'],
  [41, 'تقرير لجنة الجودة', 'PC_02_02'],
  [42, 'الحصر الفعلي للكميات', 'PC_03_02'],
  [43, 'مطابقة الكميات والكشوف', 'PC_04_01'],
  [44, 'مطابقة المواد', 'PC_04_02'],
  [23, 'كتاب غرامة التأخير', null],
  [45, 'محضر الاستلام المؤقت', 'PC_01_02'],
  [46, 'تسليم الأعمال للاستثمار', 'PC_05'],
  [47, 'قرار لجنة الاستلام النهائي', 'PC_06_01'],
  [48, 'محضر الاستلام النهائي', 'PC_06_02'],
  [24, 'تقييم المقاول', null],
];

/** خطوات عقد انتهت أعماله متأخراً ولم يُضف منها شيء؛ يُغيَّر منها ما يخص الاختبار برقم النوع */
export const progressFixture = (
  steps: Record<number, Partial<SupervisionAcceptanceStep>> = {},
  contract: Partial<SupervisionDocumentContract> = {},
  openFindings = 0,
): SupervisionAcceptanceProgress => ({
  contract: {
    id: 12,
    number: '15',
    title: 'الأعمال المدنية',
    contractorName: 'شركة البناء',
    status: 5,
    statusName: 'انتهت الأعمال',
    plannedEndDate: '2026-11-01T00:00:00',
    actualEndDate: '2026-12-01T00:00:00',
    ...contract,
  } as SupervisionDocumentContract,
  openFindings,
  steps: KINDS.map(([kind, kindName, paperCode]) => ({
    kind,
    kindName,
    paperCode,
    documentsCount: 0,
    documentId: null,
    number: null,
    documentDate: null,
    status: null,
    statusName: null,
    signaturesCount: 0,
    signedCount: 0,
    done: false,
    canCreate: true,
    blockedReason: null,
    ...steps[kind],
  })),
});
