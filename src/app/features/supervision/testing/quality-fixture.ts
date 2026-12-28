import { SupervisionQualityReport } from '../data-access/supervision.models';
import { visitFixture } from './visit-fixture';

/** تقرير لجنة جودة مسودة: قوائمه قوائم زيارة visitFixture (بند غير مطابق بملاحظته، ومتابعة، وملاحظة لم تُتابَع) */
export const qualityFixture = (over: object = {}, document: object = {}) => {
  const visit = visitFixture();
  return {
    document: {
      ...visit.document,
      kind: 41,
      kindName: 'تقرير لجنة الجودة',
      paperCode: 'PC_02_02',
      number: 'PC02-26-0001',
      summary: null,
      people: [],
      members: [
        { userId: 54, name: 'مهندسة الجودة', role: 1, roleName: 'رئيس اللجنة', jobTitle: 'مهندسة' },
        { userId: null, name: 'عضو من المالك', role: 2, roleName: 'عضو', jobTitle: null },
      ],
      signatures: [],
      isElectronic: true,
      ...document,
    },
    visitedAt: visit.visitedAt,
    checkedReferences: [1, 4],
    recommendations: 'معالجة التشقق',
    conformingCount: 0,
    conformingWithNotesCount: 0,
    nonConformingCount: 1,
    severeCount: 0,
    findingsCount: 1,
    closedFindingsCount: 0,
    checks: visit.checks,
    findings: visit.findings,
    followUps: visit.followUps,
    pendingFindings: visit.pendingFindings,
    ...over,
  } as unknown as SupervisionQualityReport;
};
