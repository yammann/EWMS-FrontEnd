import { paged, supervisionTest } from '../../testing/supervision-testing';
import { SupervisionContract } from '../../data-access/supervision.models';
import { DocumentsList } from './documents-list';

const row = (over: object) => ({
  id: 1,
  projectId: 4,
  projectCode: 'S-1',
  projectName: 'مدرسة',
  contract: null,
  kind: 12,
  kindName: 'كتاب آخر',
  number: 'DOC-26-0001',
  documentDate: '2026-12-20T00:00:00',
  sourceName: 'من الإدارة',
  status: 1,
  statusName: 'مسودة',
  needsScan: true,
  hasSignedScan: false,
  ...over,
});

describe('DocumentsList', () => {
  it('كل نوع يفتح صفحته، وما تنقصه الصورة يُقال عنه', () => {
    const { create, answer } = supervisionTest();
    const { fixture, el, text } = create(DocumentsList);
    answer(
      'SupervisionDocuments/GetAll',
      paged([
        row({}),
        row({ id: 2, kind: 4 }),
        row({ id: 3, kind: 5 }),
        row({ id: 5, kind: 7 }),
        row({ id: 6, kind: 45 }),
      ]),
    );
    fixture.detectChanges();
    expect([...el.querySelectorAll('a.number')].map((a) => a.getAttribute('href'))).toEqual([
      '/supervision/documents/1',
      '/supervision/visits/2',
      '/supervision/quantities/3',
      '/supervision/materials/5',
      '/supervision/acceptances/6',
    ]);
    expect(text()).toContain('تنتظر الصورة الموقّعة');
  });

  it('وثائق العقد: تُطلب بعقده، والإضافة لعقد موقّع وحده', () => {
    const { create, http } = supervisionTest();
    const contract = { id: 12, projectId: 4, canAddDocument: false } as SupervisionContract;
    const { fixture, button } = create(DocumentsList, { contract });
    const request = http.expectOne((r) => r.url.startsWith('/api/SupervisionDocuments/GetAll'));
    expect(request.request.urlWithParams).toContain('contractId=12');
    expect(button('وثيقة جديدة')).toBeUndefined();
    fixture.componentRef.setInput('contract', { ...contract, canAddDocument: true });
    fixture.detectChanges();
    expect(button('وثيقة جديدة')).toBeDefined();
  });

  it('تبويب «تنتظر الصورة» يطلب المسودات الناقصة وحدها', () => {
    const { create, http } = supervisionTest();
    create(DocumentsList, { awaitingScan: true });
    expect(
      http.expectOne((r) => r.url.startsWith('/api/SupervisionDocuments/GetAll')).request
        .urlWithParams,
    ).toContain('awaitingScan=true');
  });
});
