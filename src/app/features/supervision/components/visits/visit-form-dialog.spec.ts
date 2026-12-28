import { supervisionTest } from '../../testing/supervision-testing';
import { visitFixture } from '../../testing/visit-fixture';
import { VisitFormDialog } from './visit-form-dialog';

describe('VisitFormDialog', () => {
  const contract = { id: 12, number: '15', title: 'الأعمال المدنية', branchId: 1 };

  it('زيارة جديدة يلزمها من يخرج إليها، ووقتها محلي بلا Z', () => {
    const { create, sent, http } = supervisionTest();
    const { c } = create(VisitFormDialog, { contract });
    c.form.patchValue({ plannedAt: '2026-12-28T09:30' });
    c.save();
    http.expectNone((r) => r.method === 'POST');
    c.form.controls.people.at(0).patchValue({ userId: 54 });
    c.save();
    expect(sent('POST', 'SupervisionVisits/Create').request.body).toEqual({
      contractId: 12,
      visitType: 1,
      source: 1,
      plannedAt: '2026-12-28T09:30',
      paperNumber: null,
      summary: null,
      people: [{ userId: 54, title: null }],
      rowVersion: null,
    });
  });

  it('التعديل يحمل الموعد والأسماء ولا يعرض العقد', () => {
    const { create, sent } = supervisionTest();
    const { c, el } = create(VisitFormDialog, { visit: visitFixture() });
    expect(el.querySelector('[formControlName=contractId]')).toBeNull();
    expect(c.form.value.plannedAt).toBe('2026-12-26T09:30');
    c.save();
    expect(sent('PUT', 'SupervisionVisits/Update/30').request.body).toMatchObject({
      contractId: 12,
      people: [{ userId: 54, title: null }],
      rowVersion: 'v1',
    });
  });
});
