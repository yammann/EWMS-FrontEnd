import { SupervisionAccess } from '../data-access/supervision-access';
import { DocumentKind, SupervisionOwner } from '../data-access/supervision.models';
import { documentLink } from './document-kinds';

type Can = ReturnType<SupervisionAccess['can']>;

export interface RecordLink {
  path: (string | number)[];
  query?: Record<string, string | number>;
}

/** من يرى كل نوع وثيقة (SupervisionDocumentRules.PermissionsOf في الخادم)؛ وما ليس هنا فمن «الوثائق» */
const DOCUMENT_VIEW: Record<number, keyof Can> = {
  [DocumentKind.Visit]: 'viewAllVisits',
  [DocumentKind.QuantityReport]: 'viewQuantities',
  [DocumentKind.QuantitySurvey]: 'viewQuantities',
  [DocumentKind.MaterialReport]: 'viewMaterials',
  [DocumentKind.MaterialMatch]: 'viewMaterials',
  [DocumentKind.QualityReport]: 'viewQuality',
  [DocumentKind.PriceMatch]: 'viewPriceMatches',
  [DocumentKind.ProvisionalAcceptance]: 'viewAcceptances',
  [DocumentKind.FinalAcceptance]: 'viewAcceptances',
  [DocumentKind.InvestmentHandover]: 'viewAcceptances',
  [DocumentKind.ContractChange]: 'viewChanges',
  [DocumentKind.ContractAnnex]: 'viewChanges',
  [DocumentKind.ContractorWarning]: 'viewWarnings',
  [DocumentKind.Penalty]: 'viewPenalties',
  [DocumentKind.Evaluation]: 'viewEvaluations',
  [DocumentKind.TenderSession]: 'viewTenders',
  [DocumentKind.TenderAward]: 'viewTenders',
};

/**
 * صفحة الوثيقة لمن يعرض نوعها؛ null = يظهر اسمها بلا رابط. (من ينتظر توقيعه عليها وحده يصل إليها من «بانتظار توقيعي»)
 */
export const documentRecordLink = (
  can: Can,
  doc: { id: number; kind: number },
): RecordLink | null =>
  can[DOCUMENT_VIEW[doc.kind] ?? 'viewGeneralDocuments'] ? { path: documentLink(doc) } : null;

/** صفحة عملية أو عقد أو تأمين يذكرها سطر متابعة؛ null = لا يملك المستخدم صفحتها فيظهر اسمها بلا رابط */
export function recordLink(can: Can, type: number, id: number): RecordLink | null {
  if (type === SupervisionOwner.Tender)
    return can.viewTenders ? { path: ['/supervision/tenders', id] } : null;
  if (type === SupervisionOwner.Contract)
    return can.viewContracts ? { path: ['/supervision/contracts', id] } : null;
  if (type === SupervisionOwner.Guarantee)
    return can.viewGuarantees
      ? { path: ['/supervision/contracts'], query: { tab: 'guarantees', guarantee: id } }
      : null;
  return null;
}
