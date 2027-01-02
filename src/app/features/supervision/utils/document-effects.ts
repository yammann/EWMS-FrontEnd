import { DocumentKind, TenderPhase } from '../data-access/supervision.models';
import { hasTechnical } from './tender-steps';

/** أثر أرشفة الوثيقة في عقدها أو في عمليات التعاقد، وما يعود به إن أُعيدت مسودة: يُقال قبل كل منهما */
export interface DocumentEffect {
  archive: string;
  undo: string;
}

const OPENING: DocumentEffect = {
  archive: 'تعمل اللجنة في جلسات عمليات الفرع كلها حتى آخر يوم في مدتها.',
  undo: 'لا يُرسل محضر جلسة لهذه اللجنة إلى التوقيع حتى يُعتمد قرارها من جديد.',
};

/** محضر جلسة فض: ينقل عملية التعاقد إلى مغلفها التالي؛ والمالي توصية يتبعها كتاب الترسية */
export function sessionEffect(phase: number, path: number): DocumentEffect {
  if (phase === TenderPhase.Financial)
    return {
      archive: 'تُعتمد توصية اللجنة، ويُكتب بعدها كتاب الترسية.',
      undo: 'لا يُرسل كتاب الترسية إلى التوقيع حتى يُعتمد المحضر من جديد.',
    };
  if (phase === TenderPhase.Technical)
    return {
      archive:
        'تُثبَّت النتائج الفنية، وتبدأ مهلة الاعتراض إن كانت في إعدادات الفرع، وإلا يُفتح المالي.',
      undo: 'تعود العملية إلى التقييم الفني، وتُلغى مهلة الاعتراض.',
    };
  return {
    archive: `تُثبَّت نتائج الوثائق، وينتقل المؤهلون إلى المغلف ${hasTechnical(path) ? 'الفني' : 'المالي'}.`,
    undo: `تعود العملية إلى فتح الوثائق${hasTechnical(path) ? '، وتُمحى نتائج التقييم الفني' : ''}.`,
  };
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
  [DocumentKind.ContractChange]: {
    archive: 'يسري على العقد: قيمته وبنوده ومدته وأيامه المبررة.',
    undo: 'يعود العقد كما كان قبله.',
  },
  [DocumentKind.TenderAward]: {
    archive: 'تُرسى العملية على الفائز، ويُخطَر بها ثم يُنشأ عقده.',
    undo: 'تعود العملية إلى فتح المالي بلا فائز، ما لم يُنشأ منها عقد.',
  },
  [DocumentKind.AwardNotice]: {
    archive: 'تبدأ مهلة الفائز لاستكمال التعاقد، حتى التاريخ المكتوب.',
    undo: 'تُلغى مهلة الفائز حتى يُعتمد الإخطار من جديد.',
  },
  [DocumentKind.TechnicalOpeningCommittee]: OPENING,
  [DocumentKind.FinancialOpeningCommittee]: OPENING,
};
