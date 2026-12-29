import { TrackStep } from '../components/common/step-track';
import {
  BidStatus,
  DocumentKind,
  DocumentStatus,
  SupervisionTender,
  TenderPath,
  TenderPhase,
  TenderStatus,
} from '../data-access/supervision.models';

/** مغلف وثائق يُقيَّم قبل المالي؛ والمباشر بلا وثائق */
export const hasDocuments = (path: number) => path !== TenderPath.Direct;
/** مغلف فني، وترسية بنتيجة موزونة: متعدد المراحل وحده */
export const hasTechnical = (path: number) => path === TenderPath.MultiStage;
/** «جلسة الوثائق»، «جلسة المالي»… */
export const PHASE_NAMES: Record<number, string> = {
  [TenderPhase.Documents]: 'الوثائق',
  [TenderPhase.Technical]: 'الفني',
  [TenderPhase.Financial]: 'المالي',
};
/** حالة عرض وصل إلى المالي وما زال ينافس، بحسب المسار */
export const finalist = (path: number) =>
  hasTechnical(path)
    ? BidStatus.TechnicallyPassed
    : hasDocuments(path)
      ? BidStatus.Qualified
      : BidStatus.Received;
/** انتهى أمرها قبل عقد: فشلت أو أُلغيت */
export const isStopped = (t: Pick<SupervisionTender, 'status'>) =>
  t.status === TenderStatus.Failed || t.status === TenderStatus.Cancelled;

/** محضر جلسة المرحلة، أياً كانت حالته ما لم يُلغَ */
export const sessionPaper = (t: SupervisionTender, phase: number) =>
  t.papers.find(
    (p) =>
      p.kind === DocumentKind.TenderSession &&
      p.phase === phase &&
      p.status !== DocumentStatus.Cancelled,
  );

/** بعد اكتمال تواقيعه: به تنتقل العملية إلى ما بعدها */
export const archivedSession = (t: SupervisionTender, phase: number) => {
  const paper = sessionPaper(t, phase);
  return paper?.status === DocumentStatus.Archived ? paper : undefined;
};

interface Stage {
  label: string;
  /** ينتهي بالانتقال إلى ما بعد هذه الحالة */
  until: number;
  /** ما يدل على إنجازها في عملية فشلت أو أُلغيت: حالتها لا تقول أين توقفت */
  proof: boolean;
  date?: string | null;
}

/** مراحل العملية بحسب مسارها، والجارية منها (أو التي توقفت عندها) */
export function tenderSteps(t: SupervisionTender): TrackStep[] {
  const documents = archivedSession(t, TenderPhase.Documents);
  const technical = archivedSession(t, TenderPhase.Technical);
  const financial = archivedSession(t, TenderPhase.Financial);
  const awarded = t.awardedValue !== null || t.winnerName !== null;
  const opened = !!(documents || technical || financial || awarded);
  const { Draft, Approved, Receiving, DocumentsOpening, TechnicalEvaluation } = TenderStatus;
  const stages: Stage[] = [
    { label: 'الطلب', until: Draft, proof: true, date: t.createdAt },
    { label: 'الإعلان', until: Approved, proof: !!t.opensAt, date: t.opensAt },
    { label: 'العروض', until: Receiving, proof: opened, date: t.closesAt },
    ...(hasDocuments(t.path)
      ? [
          {
            label: 'الوثائق',
            until: DocumentsOpening,
            proof: !!documents,
            date: documents?.documentDate,
          },
        ]
      : []),
    ...(hasTechnical(t.path)
      ? [
          {
            label: 'الفني',
            until: TechnicalEvaluation,
            proof: !!technical,
            date: technical?.documentDate,
          },
        ]
      : []),
    ...(t.objectionEndsOn || t.status === TenderStatus.ObjectionPeriod
      ? [
          {
            label: 'الاعتراض',
            until: TenderStatus.ObjectionPeriod,
            proof: !!financial,
            date: t.objectionEndsOn,
          },
        ]
      : []),
    {
      label: 'المالي',
      until: TenderStatus.FinancialOpening,
      proof: !!financial,
      date: financial?.documentDate,
    },
    { label: 'الترسية', until: TenderStatus.FinancialOpening, proof: awarded },
    { label: 'العقد', until: TenderStatus.Awarded, proof: false },
  ];
  const stopped = isStopped(t);
  // محضر المالي يُعتمد والعملية ما زالت في المالي: التالي كتاب الترسية
  const done = (s: Stage) =>
    stopped || (s.label === 'المالي' && s.proof) ? s.proof : t.status > s.until;
  const current = stages.findIndex((s) => !done(s));
  return stages.map((s, i) => ({
    label: s.label,
    date: s.date,
    state:
      current < 0 || i < current ? 'done' : i > current ? 'next' : stopped ? 'stopped' : 'current',
  }));
}
