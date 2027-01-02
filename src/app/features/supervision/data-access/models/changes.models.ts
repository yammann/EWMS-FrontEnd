import { SupervisionChangeLimit } from './change-limit.models';
import { SupervisionContractItem } from './contracts.models';
import { SupervisionDocument, SupervisionDocumentPick } from './documents.models';
import { SupervisionBoqItem } from './projects.models';

// ─────────── أوامر التغيير (20) وملاحق العقود (21) وإنذارات المقاولين (22) ───────────

export interface SupervisionChangeLine {
  /** فارغ لبند جديد حتى يُعتمد الأمر */
  contractItemId: number | null;
  boqItemId: number | null;
  isNew: boolean;
  code: string;
  description: string;
  unit: string;
  quantityBefore: number;
  quantityChange: number;
  quantityAfter: number;
  unitPrice: number;
  valueChange: number;
  priceReason: string | null;
  estimatedUnitPrice: number | null;
  estimatedCurrencyName: string | null;
}

export interface SupervisionChangeCalculation {
  currency: number;
  currencyName: string;
  contractValue: number;
  valueBefore: number;
  valueChange: number;
  valueAfter: number;
  durationBefore: number;
  extensionDays: number;
  durationAfter: number;
  plannedEndBefore: string | null;
  plannedEndAfter: string | null;
  justifiedDays: number;
  limit: SupervisionChangeLimit;
  /** يغيّر القيمة أو المدة: دراسة تبريرية قبل الإرسال، وملحق بعد الاعتماد */
  needsJustification: boolean;
  /** في التفاصيل والمعاينة فقط */
  lines: SupervisionChangeLine[];
}

export interface SupervisionContractChange extends SupervisionChangeCalculation {
  document: SupervisionDocument;
  /** ترتيبه بين أوامر العقد المعتمدة؛ null حتى يُعتمد */
  sequence: number | null;
  requestedBy: number;
  requestedByName: string;
  reason: string;
  exceptionalDecision: string | null;
  exceptionalReason: string | null;
  linesCount: number;
  hasJustification: boolean;
  annex: SupervisionDocumentPick | null;
  canAddAnnex: boolean;
}

export interface SupervisionChangePreview extends SupervisionChangeCalculation {
  /** ما يمنع إرساله للتوقيع كما هو؛ لا يمنع حفظ المسودة */
  problem: string | null;
  warnings: string[];
}

export interface SupervisionChangeForm {
  contractId: number;
  number: string | null;
  title: string;
  currency: number;
  currencyName: string;
  value: number;
  currentValue: number;
  durationDays: number;
  currentDurationDays: number;
  plannedEndDate: string | null;
  justifiedDays: number;
  limit: SupervisionChangeLimit;
  /** عقد بلا بنود: يُكتب مبلغ التغيير بدلها */
  isLumpSum: boolean;
  /** عقد مفسوخ: لا بنود ولا تمديد */
  onlyJustifiedDays: boolean;
  items: SupervisionContractItem[];
  /** بنود جدول الكميات غير الموجودة في العقد */
  boqItems: SupervisionBoqItem[];
  boqCurrencyName: string | null;
}

/** بند من العقد (contractItemId) أو جديد بسعر معلَّل (boqItemId، أو كود ووصف ووحدة باليد) */
export interface SupervisionChangeLineInput {
  contractItemId?: number | null;
  boqItemId?: number | null;
  code?: string | null;
  description?: string | null;
  unit?: string | null;
  unitPrice?: number | null;
  priceReason?: string | null;
  quantityChange: number;
}

export interface SupervisionContractChangeInput {
  contractId: number;
  paperNumber?: string | null;
  documentDate: string;
  summary?: string | null;
  requestedBy: number;
  reason: string;
  /** القائمة كاملة في كل حفظ */
  lines: SupervisionChangeLineInput[];
  valueChange: number | null;
  extensionDays: number;
  justifiedDays: number;
  exceptionalDecision: string | null;
  exceptionalReason: string | null;
  rowVersion: string | null;
}

export interface SupervisionContractAnnex {
  document: SupervisionDocument;
  /** الأمر كاملاً ببنوده */
  change: SupervisionContractChange;
}

export interface SupervisionContractAnnexInput {
  changeId: number;
  paperNumber?: string | null;
  documentDate: string;
  summary?: string | null;
  rowVersion: string | null;
}

export interface SupervisionWarning {
  document: SupervisionDocument;
  reason: number;
  reasonName: string;
  requiredAction: string;
  deadline: string;
  /** ما بقي من المهلة لإنذار معتمد (سالب = فاتت) */
  daysLeft: number | null;
  sequence: number;
}

export interface SupervisionWarningInput {
  contractId: number;
  paperNumber?: string | null;
  documentDate: string;
  summary?: string | null;
  reason: number;
  requiredAction: string;
  deadline: string;
  rowVersion: string | null;
}
