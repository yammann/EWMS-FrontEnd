import {
  SupervisionMaterialLineInput,
  SupervisionMaterialReport,
  SupervisionMaterialReportInput,
  SupervisionQuantityLineInput,
  SupervisionQuantityReport,
  SupervisionQuantityReportInput,
} from '../data-access/supervision.models';

const day = (value: string | null) => value?.slice(0, 10) ?? null;

/** محضر الحصر كما هو مع كمياته الجديدة: شبكة الإدخال تعدّل الأسطر وحدها، والبيانات في نموذجها */
export const quantityInput = (
  r: SupervisionQuantityReport,
  lines: SupervisionQuantityLineInput[],
): SupervisionQuantityReportInput => ({
  contractId: r.document.contract!.id,
  source: r.document.source,
  paperNumber: r.document.paperNumber,
  documentDate: day(r.document.documentDate)!,
  stageNumber: r.stageNumber,
  isFinal: r.isFinal,
  isCumulative: r.isCumulative,
  periodFrom: day(r.periodFrom)!,
  periodTo: day(r.periodTo)!,
  progressPercent: r.progressPercent,
  summary: r.document.summary,
  people: null,
  lines,
  rowVersion: r.document.rowVersion,
});

/** تقرير المواد كما هو مع مواده الجديدة */
export const materialInput = (
  r: SupervisionMaterialReport,
  lines: SupervisionMaterialLineInput[],
): SupervisionMaterialReportInput => ({
  contractId: r.document.contract!.id,
  source: r.document.source,
  paperNumber: r.document.paperNumber,
  documentDate: day(r.document.documentDate)!,
  warehouseName: r.warehouseName,
  receivedByName: r.receivedByName,
  receivedDate: day(r.receivedDate),
  withdrawalReportNumber: r.withdrawalReportNumber,
  withdrawalReportDate: day(r.withdrawalReportDate),
  controlReportNumber: r.controlReportNumber,
  controlReportDate: day(r.controlReportDate),
  quantityReportId: r.quantityReportId,
  summary: r.document.summary,
  people: null,
  lines,
  rowVersion: r.document.rowVersion,
});
