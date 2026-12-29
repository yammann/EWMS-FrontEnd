import { SupervisionTender } from '../data-access/supervision.models';
import { tenderSample } from '../testing/tender-samples';
import { tenderSteps } from './tender-steps';

const show = (t: Partial<SupervisionTender>) =>
  tenderSteps(tenderSample(t))
    .map((s) => `${s.label}:${s.state}`)
    .join(' ');
const session = (phase: number, status = 3) => ({
  documentId: phase,
  kind: 62,
  kindName: 'محضر',
  phase,
  phaseName: '',
  number: `S-${phase}`,
  documentDate: '2027-01-20',
  status,
  statusName: '',
});

describe('tenderSteps', () => {
  it('follows the stages of each path', () => {
    expect(show({ path: 1, status: 3 })).toBe(
      'الطلب:done الإعلان:done العروض:current المالي:next الترسية:next العقد:next',
    );
    expect(show({ path: 2, status: 4 })).toContain('العروض:done الوثائق:current المالي:next');
    expect(show({ path: 3, status: 5 })).toContain('الوثائق:done الفني:current المالي:next');
  });

  it('shows the objection period only when the branch has one', () => {
    expect(show({ path: 3, status: 7 })).not.toContain('الاعتراض');
    expect(show({ path: 3, status: 6, objectionEndsOn: '2027-01-25' })).toContain(
      'الفني:done الاعتراض:current المالي:next',
    );
  });

  it('moves to the award once the financial minutes are signed', () => {
    expect(show({ status: 7, papers: [session(3, 2)] })).toContain('المالي:current الترسية:next');
    expect(show({ status: 7, papers: [session(3)] })).toContain('المالي:done الترسية:current');
    expect(show({ status: 8 })).toContain('الترسية:done العقد:current');
    expect(show({ status: 9 })).not.toContain('current');
  });

  it('marks where a failed or cancelled tender stopped', () => {
    expect(show({ status: 11 })).toContain('الطلب:done الإعلان:stopped العروض:next');
    expect(show({ status: 10, opensAt: '2027-01-01' })).toContain('الإعلان:done العروض:stopped');
    expect(show({ status: 10, opensAt: '2027-01-01', papers: [session(1)] })).toContain(
      'الوثائق:done المالي:stopped',
    );
  });
});
