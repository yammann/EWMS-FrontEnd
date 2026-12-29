import { waitingSample } from '../../testing/monitoring-samples';
import { supervisionTest } from '../../testing/supervision-testing';
import { WaitingTable } from './waiting-table';

describe('WaitingTable', () => {
  function open(items: object[]) {
    const view = supervisionTest().create(WaitingTable, { items });
    const links = [...view.el.querySelectorAll('a')].map((a) => a.getAttribute('href'));
    return { ...view, links };
  }

  it('says where it stops, with whom, since when, and by how much it is late', () => {
    const { text, links } = open([waitingSample()]);
    expect(links).toEqual(['/supervision/tenders/4', '/supervision/tender-sessions/912']);
    expect(text()).toContain('سامر، قسم العقود');
    expect(text()).toContain('منذ 12 يوماً');
    expect(text()).toContain('5 أيامالمهلة: 7 أيام');
  });

  it('warns when nobody in the branch holds the permission of the step', () => {
    const { el } = open([waitingSample({ responsible: [], responsibleTotal: 0 })]);
    expect(el.querySelector('.missing')?.textContent).toBe('لا أحد يملك هذه الصلاحية');
  });

  it('counts the names that were not sent', () => {
    const { text } = open([waitingSample({ responsibleTotal: 4 })]);
    expect(text()).toContain('ومعهم 3');
  });

  it('names a document by its number, and a contract that has none yet', () => {
    const document = waitingSample({
      entityType: 9,
      entityId: 30,
      number: 'EV-26-0001',
      title: 'تقييم مقاول',
      documentId: 30,
      documentKind: 24,
      documentNumber: 'EV-26-0001',
      isLate: false,
      days: 0,
    });
    const contract = waitingSample({
      entityType: 2,
      number: null,
      documentId: null,
      documentKind: null,
      documentKindName: null,
      documentNumber: null,
    });
    const { links, text } = open([document, contract]);
    expect(links).toEqual(['/supervision/evaluations/30', '/supervision/contracts/4']);
    expect(text()).toContain('ضمن المهلة');
    expect(text()).toContain('بلا رقم بعد');
  });
});
