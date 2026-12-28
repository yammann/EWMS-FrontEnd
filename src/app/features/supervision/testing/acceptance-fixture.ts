import { SupervisionAcceptance } from '../data-access/supervision.models';
import { quantityFixture } from './report-fixtures';

/** أعضاء اللجنة كما يعيدهم قرار تشكيلها؛ المحضر نفسه لا يحملهم */
export const committeeMembers = [
  { userId: 54, name: 'رئيسة اللجنة', role: 1, roleName: 'رئيس اللجنة', jobTitle: null },
  { userId: null, name: 'عضو من المالك', role: 2, roleName: 'عضو', jobTitle: null },
];

/** محضر استلام مؤقت مقبول، ضمانه سنة من يوم الكشف */
export const acceptanceFixture = (over: object = {}, document: object = {}) =>
  ({
    document: {
      ...quantityFixture().document,
      id: 45,
      kind: 45,
      kindName: 'محضر الاستلام المؤقت',
      paperCode: 'PC_01_02',
      number: 'PC12-26-0001',
      source: 1,
      people: [],
      isElectronic: true,
      signatures: [],
      submitBlockedReason: null,
      contract: {
        id: 12,
        number: '15',
        title: 'الأعمال المدنية',
        contractorName: 'شركة البناء',
        status: 5,
        actualEndDate: '2026-12-01T00:00:00',
      },
      ...document,
    },
    committeeDocumentId: 40,
    committeeNumber: 'PC11-26-0001',
    committeeDate: '2026-12-05T00:00:00',
    committeeStatus: 3,
    committeeStatusName: 'مؤرشفة',
    inspectionDate: '2026-12-20T00:00:00',
    result: 1,
    resultName: 'مقبول',
    committeeNotes: null,
    warrantyStart: '2026-12-20T00:00:00',
    warrantyEnd: '2027-12-20T00:00:00',
    warrantyMonths: 12,
    contractorSignerName: 'ممثل الشركة',
    ownerDelegateName: null,
    claimNumber: null,
    claimDate: null,
    endOfWorksNumber: 'P06-26-0001',
    endOfWorksDate: '2026-12-01T00:00:00',
    provisionalNumber: null,
    provisionalDate: null,
    deductionsTotal: 1200,
    currency: 1,
    currencyName: 'دولار',
    ...over,
  }) as unknown as SupervisionAcceptance;

/** محضر استلام نهائي على العقد نفسه */
export const finalAcceptanceFixture = (over: object = {}, document: object = {}) =>
  acceptanceFixture(
    {
      committeeDocumentId: 47,
      committeeNumber: 'PC61-27-0001',
      provisionalNumber: 'PC12-26-0001',
      provisionalDate: '2026-12-20T00:00:00',
      claimNumber: '77',
      ...over,
    },
    { id: 48, kind: 48, kindName: 'محضر الاستلام النهائي', number: 'PC62-27-0001', ...document },
  );
