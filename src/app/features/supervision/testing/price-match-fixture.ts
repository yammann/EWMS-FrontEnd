import { SupervisionPriceMatch } from '../data-access/supervision.models';
import { quantityFixture } from './report-fixtures';

const line = (contractItemId: number, code: string, over: object = {}) => ({
  id: 0,
  contractItemId,
  code,
  description: `بند ${code}`,
  unit: 'م3',
  statementsQuantity: 0,
  approvedQuantity: 0,
  difference: 0,
  unitPrice: 10,
  differenceValue: 0,
  note: null,
  ...over,
});

/** مطابقة كشوف مسودة: بند زاد في الكشوف، وبند نُفّذ ولم يرد فيها، وبند متطابق */
export const priceMatchFixture = (over: object = {}, document: object = {}) =>
  ({
    document: {
      ...quantityFixture().document,
      id: 43,
      kind: 43,
      kindName: 'مطابقة الكميات والكشوف',
      paperCode: 'PC_04_01',
      number: 'PC41-26-0001',
      source: 1,
      people: [],
      isElectronic: true,
      signatures: [],
      submitBlockedReason: null,
      ...document,
    },
    quantityReportId: 340,
    quantityReportKind: 42,
    quantityReportKindName: 'الحصر الفعلي للكميات',
    quantityReportNumber: 'PC03-26-0001',
    quantityReportDate: '2026-12-20T00:00:00',
    measuredTo: '2026-12-18T00:00:00',
    quantityReportArchived: true,
    endOfWorksNumber: 'P06-26-0001',
    endOfWorksDate: '2026-12-01T00:00:00',
    statementsCount: 6,
    finalStatementNumber: '6',
    finalStatementDate: '2026-12-10T00:00:00',
    linesCount: 3,
    differencesCount: 2,
    approvedTotal: 1500,
    statementsTotal: 1550,
    toDeduct: 100,
    toAdd: 50,
    net: -50,
    currency: 1,
    currencyName: 'دولار',
    lines: [
      line(501, 'A1', {
        id: 1,
        statementsQuantity: 110,
        approvedQuantity: 100,
        difference: -10,
        differenceValue: -100,
      }),
      line(502, 'A2', { id: 2, approvedQuantity: 5, difference: 5, differenceValue: 50 }),
      line(503, 'A3', { id: 3, statementsQuantity: 45, approvedQuantity: 45, note: 'مطابق' }),
    ],
    ...over,
  }) as unknown as SupervisionPriceMatch;
