import { SupervisionSignature } from '../data-access/supervision.models';

/** توقيع رئيس الفرع وهو ينتظر؛ يُغيَّر منه ما يخص الاختبار */
export const signatureFixture = (
  over: Partial<SupervisionSignature> = {},
): SupervisionSignature => ({
  id: 1,
  kind: 1,
  role: 1,
  capacity: 'رئيس الفرع',
  isClearance: false,
  step: 1,
  userId: null,
  signerName: null,
  jobTitle: null,
  decision: 1,
  decisionName: 'بانتظار',
  decidedAt: null,
  note: null,
  deductionAmount: null,
  hasSignature: false,
  holders: null,
  canDecide: false,
  ...over,
});
