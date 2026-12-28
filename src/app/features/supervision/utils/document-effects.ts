import { DocumentKind } from '../data-access/supervision.models';

/** أثر أرشفة الوثيقة في عقدها، وما يعود به إن أُعيدت مسودة: يُقال قبل كل منهما */
export interface DocumentEffect {
  archive: string;
  undo: string;
}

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
};
