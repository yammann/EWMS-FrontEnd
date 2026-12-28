import { SupervisionVisit } from '../data-access/supervision.models';

/** قوائم كشف ميداني كما يعيدها الخادم مع الزيارة ومع تقرير لجنة الجودة */
export type FieldLists = Pick<
  SupervisionVisit,
  'checks' | 'findings' | 'followUps' | 'pendingFindings'
>;

/** ما تُربط به صور الكشف: ما فُتح فيه، وما تابعه أو يُنتظر أن يتابعه */
export const linkableFindings = (lists: FieldLists) =>
  [
    ...lists.findings,
    ...lists.followUps.map((f) => ({
      id: f.findingId,
      refNumber: f.refNumber,
      description: f.description,
    })),
    ...lists.pendingFindings,
  ].sort((a, b) => a.refNumber - b.refNumber);
