import {
  SupervisionContractingDashboard,
  SupervisionDeadline,
  SupervisionIndicator,
  SupervisionIndicators,
  SupervisionWaiting,
} from '../data-access/supervision.models';

/** سطر منتظر كما يعيده الخادم: عملية تقف عند محضر ينتظر توقيعاً، متأخرة خمسة أيام */
export const waitingSample = (changes: Partial<SupervisionWaiting> = {}): SupervisionWaiting => ({
  entityType: 10,
  entityId: 4,
  number: 'TN-26-0004',
  title: 'أعمال العزل والتشطيب',
  branchId: 6,
  branchName: 'فرع الإشراف',
  projectId: 7,
  projectCode: '0-26-R-1450',
  projectName: 'ترميم مدرسة',
  tenderId: 4,
  contractId: null,
  contractorName: null,
  documentId: 912,
  documentKind: 62,
  documentKindName: 'محضر جلسة فض العروض',
  documentNumber: 'TS-26-0003',
  step: 14,
  stepName: 'التوقيع',
  since: '2026-12-17T10:20:00',
  days: 12,
  targetDays: 7,
  isLate: true,
  responsible: [{ userId: 61, name: 'سامر', capacity: 'قسم العقود' }],
  responsibleTotal: 1,
  ...changes,
});

export const deadlineSample = (
  changes: Partial<SupervisionDeadline> = {},
): SupervisionDeadline => ({
  kind: 3,
  kindName: 'مهلة الفائز لاستكمال التعاقد',
  entityType: 10,
  entityId: 4,
  number: 'TN-26-0004',
  title: 'أعمال العزل والتشطيب',
  branchId: 6,
  projectId: 7,
  projectCode: '0-26-R-1450',
  projectName: 'ترميم مدرسة',
  dueDate: '2027-01-08T00:00:00',
  daysLeft: 10,
  isOverdue: false,
  ...changes,
});

export const dashboardSample = (
  changes: Partial<SupervisionContractingDashboard> = {},
): SupervisionContractingDashboard => ({
  branchId: 6,
  branchName: 'فرع الإشراف',
  asOf: '2026-12-29T10:20:00',
  horizonDays: 30,
  tenders: [
    { status: 1, statusName: 'مسودة', count: 2 },
    { status: 2, statusName: 'معتمد', count: 0 },
    { status: 3, statusName: 'استلام العروض', count: 3 },
  ],
  tendersTotal: 5,
  contracts: [
    { status: 1, statusName: 'قيد الإعداد', count: 2 },
    { status: 2, statusName: 'بانتظار التصديق', count: 0 },
  ],
  contractsTotal: 2,
  waitingTotal: 6,
  lateTotal: 1,
  waitingSteps: [{ step: 14, stepName: 'التوقيع', count: 4, late: 1 }],
  stalled: [waitingSample()],
  deadlines: [deadlineSample()],
  deadlinesTotal: 1,
  overdueDeadlines: 0,
  guarantees: [
    {
      kind: 2,
      kindName: 'نهائي',
      currency: 1,
      currencyName: 'دولار',
      heldCount: 9,
      heldAmount: 41000,
      expiringCount: 2,
      expiringAmount: 5000,
      expiredCount: 0,
      expiredAmount: 0,
      releasableCount: 1,
      releasableAmount: 1500,
    },
  ],
  changeLimits: [],
  changeLimitsTotal: 0,
  ...changes,
});

export const indicatorSample = (
  changes: Partial<SupervisionIndicator> = {},
): SupervisionIndicator => ({
  key: 'announced',
  label: 'عمليات أُعلن عنها',
  unit: 'count',
  currency: null,
  currencyName: null,
  value: 8,
  previous: 5,
  changePercent: 60,
  isSnapshot: false,
  higherIsBetter: null,
  items: [{ label: 'مناقصة', value: 3, previous: 1 }],
  ...changes,
});

export const indicatorsSample = (
  indicators: SupervisionIndicator[] = [indicatorSample()],
): SupervisionIndicators => ({
  from: '2026-12-01T00:00:00',
  to: '2026-12-31T00:00:00',
  previousFrom: '2026-11-01T00:00:00',
  previousTo: '2026-11-30T00:00:00',
  branchId: 6,
  branchName: 'فرع الإشراف',
  sections: [
    { key: 'tenders', title: 'الطرح والعروض', indicators },
    { key: 'performance', title: 'الأداء', indicators: [] },
  ],
});
