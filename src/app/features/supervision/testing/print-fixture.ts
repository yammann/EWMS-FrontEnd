import { SupervisionDocument, SupervisionDocumentPrint } from '../data-access/supervision.models';

/** توقيع كما يُطبع: بالمنصب (1) أو بعضوية اللجنة (2) */
export const printSignature = (id: number, over: object = {}, image: string | null = null) => ({
  signature: {
    id,
    kind: 1,
    role: 1,
    capacity: 'رئيس الفرع',
    isClearance: false,
    step: 1,
    userId: null,
    signerName: null,
    jobTitle: null,
    decision: 1,
    decisionName: 'بانتظار',
    decidedAt: null,
    note: null,
    deductionAmount: null,
    ...over,
  },
  decidedAtHijri: image ? '1448/07/17' : null,
  image,
});

/** ما يعيده الخادم لطباعة وثيقة أُرسلت للتوقيع */
export const printFixture = (document: SupervisionDocument, over: object = {}) =>
  ({
    document: { ...document, status: 2, statusName: 'بانتظار التواقيع' },
    branchName: 'فرع الإشراف الهندسي',
    documentDateHijri: '1448/07/16',
    ownerName: 'مديرية التربية',
    subOwnerName: null,
    executingBranchName: 'فرع دمشق',
    siteName: null,
    governorateName: 'دمشق',
    area: 'المزة',
    workTypeName: 'إنشاء',
    executionOrderNumber: '9',
    executionOrderDate: '2026-01-10T00:00:00',
    endOfWorksNumber: 'P06-26-0001',
    endOfWorksDate: '2026-12-01T00:00:00',
    signatures: [printSignature(1)],
    ...over,
  }) as unknown as SupervisionDocumentPrint;
