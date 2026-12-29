import { DocumentKind } from '../data-access/supervision.models';

/** أثر أرشفة الوثيقة في عقدها أو في عمليات التعاقد، وما يعود به إن أُعيدت مسودة: يُقال قبل كل منهما */
export interface DocumentEffect {
  archive: string;
  undo: string;
}

const OPENING: DocumentEffect = {
  archive: 'تعمل اللجنة في جلسات عمليات الفرع كلها حتى آخر يوم في مدتها.',
  undo: 'لا يُرسل محضر جلسة لهذه اللجنة إلى التوقيع حتى يُعتمد قرارها من جديد.',
};

/** ما يغيّر حالة العقد بتاريخ مكتوب في الوثيقة. ومحضرا الاستلام أثرهما من قرار اللجنة (acceptanceEffect) */
export const DOCUMENT_EFFECTS: Record<number, DocumentEffect> = {
  [DocumentKind.Commencement]: {
    archive: 'يصير العقد قيد التنفيذ وتبدأ مدته من تاريخ المباشرة المكتوب.',
    undo: 'يعود العقد مصدَّقاً بانتظار المباشرة، وتتوقف مدته.',
  },
  [DocumentKind.EndOfWorks]: {
    archive: 'تنتهي أعمال العقد في التاريخ المكتوب، ويتوقف حساب مدته.',
    undo: 'يعود العقد قيد التنفيذ، ويُستأنف حساب مدته.',
  },
  [DocumentKind.TechnicalOpeningCommittee]: OPENING,
  [DocumentKind.FinancialOpeningCommittee]: OPENING,
};
