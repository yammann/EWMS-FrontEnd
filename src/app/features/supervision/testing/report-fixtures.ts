import {
  SupervisionMaterialReport,
  SupervisionQuantityReport,
} from '../data-access/supervision.models';

const document = (kind: number, over: object) => ({
  id: 340,
  projectId: 4,
  projectCode: 'S-1',
  projectName: 'مدرسة',
  branchId: 1,
  contract: { id: 12, number: '15', title: 'الأعمال المدنية', contractorName: 'شركة البناء' },
  kind,
  kindName: 'وثيقة',
  paperCode: 'P_04',
  source: 2,
  sourceName: 'وارد من الفرع التنفيذي',
  number: 'P04-26-0002',
  paperNumber: '9',
  documentDate: '2026-12-26T00:00:00',
  summary: null,
  status: 1,
  statusName: 'مسودة',
  needsScan: true,
  hasSignedScan: false,
  people: [{ userId: 54, name: 'مهندسة الإشراف', title: 'فريق الإشراف' }],
  members: [],
  warnings: [],
  createdByName: 'سامر',
  createdAt: '2026-12-26T09:00:00',
  rowVersion: 'v1',
  canEdit: true,
  canAttach: true,
  canDelete: true,
  ...over,
});

const line = (id: number, code: string, over: object = {}) => ({
  id: 0,
  contractItemId: id,
  code,
  description: `بند ${code}`,
  unit: 'م3',
  contractQuantity: 100,
  executionQuantity: null,
  supervisionQuantity: null,
  surveyQuantity: null,
  contractorQuantity: null,
  note: null,
  measuredQuantity: null,
  previousQuantity: 0,
  totalQuantity: 0,
  overrunQuantity: 0,
  ...over,
});

/** محضر حصر مسودة: بند كُتبت كمياته، وبندان لم يُكتبا (كما يعيدهما allItems) */
export const quantityFixture = (over: object = {}, documentOver: object = {}) =>
  ({
    document: document(5, documentOver),
    stageNumber: 2,
    isFinal: false,
    isCumulative: false,
    periodFrom: '2026-12-01T00:00:00',
    periodTo: '2026-12-25T00:00:00',
    progressPercent: 30,
    measuredPercent: 26.5,
    executedValue: 1200,
    linesCount: 1,
    lines: [
      line(501, 'A1', {
        id: 1,
        executionQuantity: 42,
        supervisionQuantity: 40,
        contractorQuantity: 45,
        measuredQuantity: 40,
        previousQuantity: 50,
        totalQuantity: 90,
      }),
      line(502, 'A2', { previousQuantity: 10, totalQuantity: 10 }),
      line(503, 'B1'),
    ],
    ...over,
  }) as unknown as SupervisionQuantityReport;

/** حصر فعلي مسودة بلجنته: بند قاسه فريق المساحة ورفعه المقاول، وبند لم يُقَس */
export const surveyFixture = (over: object = {}, documentOver: object = {}) =>
  quantityFixture(
    {
      isFinal: true,
      isCumulative: true,
      stageNumber: null,
      progressPercent: null,
      lines: [
        line(501, 'A1', {
          id: 1,
          surveyQuantity: 96,
          contractorQuantity: 104.5,
          measuredQuantity: 96,
          previousQuantity: 90,
          totalQuantity: 96,
        }),
        line(502, 'A2', { previousQuantity: 10, totalQuantity: 10 }),
      ],
      ...over,
    },
    {
      kind: 42,
      source: 1,
      paperCode: 'PC_03_02',
      number: 'PC03-26-0001',
      people: [],
      members: [
        { userId: 54, name: 'مهندس المساحة', role: 1, roleName: 'رئيس اللجنة', jobTitle: null },
      ],
      ...documentOver,
    },
  );

/** تقرير مواد مسودة بمادة واحدة فيها فرق */
export const materialFixture = (over: object = {}, documentOver: object = {}) =>
  ({
    document: document(7, { paperCode: 'P_05', number: 'P05-26-0001', ...documentOver }),
    warehouseName: 'المستودع المركزي',
    receivedByName: 'أمين الموقع',
    receivedDate: '2026-12-22T00:00:00',
    withdrawalReportNumber: '77',
    withdrawalReportDate: '2026-12-22T00:00:00',
    controlReportNumber: null,
    controlReportDate: null,
    quantityReportId: 340,
    quantityReportNumber: 'P04-26-0002',
    quantityReportDate: '2026-12-26T00:00:00',
    endOfWorksNumber: null,
    endOfWorksDate: null,
    linesCount: 1,
    differencesCount: 1,
    differencesValue: 325,
    lines: [
      {
        id: 1,
        materialCode: '1.10',
        material: 'حديد مبروم',
        unit: 'طن',
        withdrawnQuantity: 20,
        executedQuantity: 18.5,
        returnedQuantity: 1,
        differenceQuantity: 0.5,
        unitPrice: 650,
        differenceValue: 325,
        proposedAction: 'إعادة الباقي',
      },
    ],
    ...over,
  }) as unknown as SupervisionMaterialReport;
