import { dayText } from '@core/utils/format';
import {
  AcceptanceResult,
  DocumentKind,
  SupervisionAcceptance,
} from '../data-access/supervision.models';
import { DocumentEffect } from './document-effects';

/** أثر محضر الاستلام في عقده حين يُؤرشف، وما يعود به إن أُعيد مسودة. المرفوض يُؤرشف بلا أثر */
export function acceptanceEffect(a: SupervisionAcceptance): DocumentEffect {
  if (a.result === AcceptanceResult.Rejected)
    return {
      archive: 'المحضر مرفوض، فيُؤرشف ولا يتغيّر العقد، ثم يُضاف محضر جديد بعد إعادة الكشف.',
      undo: 'المحضر مرفوض، فلا يتغيّر العقد.',
    };
  return a.document.kind === DocumentKind.FinalAcceptance
    ? {
        archive: 'يصير العقد مستلماً نهائياً، ويُطلب القرار في كفالاته.',
        undo: 'يعود العقد مستلماً مؤقتاً.',
      }
    : {
        archive: `يصير العقد مستلماً مؤقتاً، ويبدأ ضمانه من ${dayText(a.warrantyStart)} إلى ${dayText(a.warrantyEnd)}.`,
        undo: 'يعود العقد إلى «انتهت الأعمال»، ويُلغى ضمانه.',
      };
}
