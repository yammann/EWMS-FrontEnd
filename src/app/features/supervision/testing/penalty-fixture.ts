import {
  SupervisionPenalty,
  SupervisionPenaltyCalculation,
} from '../data-access/supervision.models';
import { quantityFixture } from './report-fixtures';

/** مثال الفرع: 147 يوماً، منها 21 جمعة و45 مبررة = 81 يوماً بلغت السقف */
export const penaltyCalculation: SupervisionPenaltyCalculation = {
  delayFrom: '2026-07-07T00:00:00',
  delayTo: '2026-12-01T00:00:00',
  calendarDays: 147,
  fridayDays: 21,
  justifiedDays: 45,
  effectiveDays: 81,
  dailyPercent: 0.1,
  doublesEveryDays: 15,
  capPercent: 20,
  appliedPercent: 20,
  isCapped: true,
  contractValue: 100_000,
  statementsTotal: 110_000,
  baseAmount: 110_000,
  amount: 22_000,
  currency: 1,
  currencyName: 'دولار',
};

export const penaltyFixture = (over: object = {}, document: object = {}) =>
  ({
    ...penaltyCalculation,
    document: {
      ...quantityFixture().document,
      id: 23,
      kind: 23,
      kindName: 'كتاب غرامة التأخير',
      paperCode: null,
      number: 'PN-26-0001',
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
    ...over,
  }) as unknown as SupervisionPenalty;
