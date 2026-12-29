import { TERMS, criterion, tenderSample } from '../../testing/tender-samples';
import { supervisionTest } from '../../testing/supervision-testing';
import { TenderFormPage } from './tender-form-page';

const PROJECT = {
  id: 7,
  code: 'P-7',
  name: 'جسر',
  statusName: 'جارٍ',
  currentBoqId: 3,
  canAddTender: true,
};
const defaults = (path: number) => ({
  offerValidityDays: 30,
  docsPassScore: path === 1 ? 0 : 60,
  technicalPassScore: path === 3 ? 70 : null,
  technicalWeightPercent: path === 3 ? 60 : null,
  minAnnouncementDays: 15,
  terms: TERMS,
  criteria: [
    ...(path === 1 ? [] : [criterion(1, 'السجل التجاري', 50, true), criterion(1, 'خبرة', 50)]),
    ...(path === 3 ? [criterion(2, 'منهجية التنفيذ', 100)] : []),
  ],
  optionalCriteria: path === 1 ? [] : [criterion(1, 'المعدات والآليات', 20)],
});
const boqItem = (id: number, quantity: number, contractedQuantity = 0) =>
  ({
    id,
    code: `A${id}`,
    section: null,
    description: 'كابل',
    unit: 'م',
    quantity,
    contractedQuantity,
  }) as never;

describe('TenderFormPage', () => {
  function open(options: Parameters<typeof supervisionTest>[0]) {
    const t = supervisionTest(options);
    return { ...t, ...t.create(TenderFormPage) };
  }
  function create() {
    const view = open({ id: 0, query: { project: '7' } });
    view.answer('SupervisionProjects/Get/7', PROJECT);
    view.answer('SupervisionTenders/Defaults', defaults(2));
    view.fixture.detectChanges();
    view.c.form.patchValue({
      title: ' كهرباء ',
      requestingParty: 'قسم الإشراف',
      maxDurationDays: 90,
    });
    return view;
  }

  it('starts from the branch defaults and sends only what the path has', () => {
    const { c, sent } = create();
    c.save();
    const body = sent('POST', 'SupervisionTenders/Create').request.body;
    expect(body).toMatchObject({
      projectId: 7,
      path: 2,
      title: 'كهرباء',
      docsPassScore: 60,
      technicalPassScore: null,
      technicalWeightPercent: null,
      offerValidityDays: 30,
      terms: TERMS,
      items: [],
      rowVersion: null,
    });
    expect(body.criteria).toEqual([
      { phase: 1, title: 'السجل التجاري', maxScore: 50, isMandatory: true },
      { phase: 1, title: 'خبرة', maxScore: 50, isMandatory: false },
    ]);
  });

  it('adds the technical stage with the path and keeps what the user wrote', () => {
    const { c, answer, sent } = create();
    c.form.controls.documents.at(1).patchValue({ maxScore: 30 });
    c.form.controls.documents.markAsDirty();
    c.form.controls.path.setValue(3);
    answer('SupervisionTenders/Defaults', defaults(3));
    c.save();
    const body = sent('POST', 'SupervisionTenders/Create').request.body;
    expect(body).toMatchObject({ path: 3, technicalPassScore: 70, technicalWeightPercent: 60 });
    expect(body.criteria.map((x: { maxScore: number }) => x.maxScore)).toEqual([50, 30, 100]);
  });

  it('sends no criteria for a direct purchase', () => {
    const { c, answer, sent } = create();
    c.form.controls.path.setValue(1);
    answer('SupervisionTenders/Defaults', defaults(1));
    c.save();
    expect(sent('POST', 'SupervisionTenders/Create').request.body).toMatchObject({
      path: 1,
      docsPassScore: null,
      criteria: [],
    });
  });

  it('puts out what is left of an item, and refuses more than the bill has', () => {
    const { c, http, sent } = create();
    c.addFromBoq([boqItem(1, 100, 30), boqItem(2, 50, 50)]);
    const [first, second] = c.items.array.controls;
    expect(first!.controls.quantity.value).toBe(70);
    expect(second!.controls.quantity.value).toBeNull();
    second!.controls.quantity.setValue(51);
    c.save();
    http.expectNone((r) => r.method === 'POST');
    expect(c.error()).toContain('البند 2');
    second!.controls.quantity.setValue(50);
    c.save();
    expect(sent('POST', 'SupervisionTenders/Create').request.body.items).toEqual([
      { boqItemId: 1, quantity: 70 },
      { boqItemId: 2, quantity: 50 },
    ]);
  });

  it('shows the errors of nested fields after a failed save', async () => {
    const { c, el, fixture, text } = create();
    c.form.controls.docsPassScore.setValue(null);
    await fixture.whenStable();
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(text()).toContain('علامة بين 0 و500');
  });

  it('edits a draft: saved values win over the defaults', () => {
    const { c, answer, sent, fixture } = open({ id: 5 });
    const tender = tenderSample({
      canEdit: true,
      docsPassScore: 45,
      criteria: [criterion(1, 'سابقة أعمال', 80)],
      items: [
        {
          boqItemId: 9,
          boqVersion: 1,
          sortOrder: 1,
          code: 'B9',
          description: 'لوحة',
          unit: 'عدد',
          quantity: 4,
          boqQuantity: 6,
          estimatedUnitPrice: null,
        },
      ],
    });
    answer('SupervisionTenders/Get/5', tender);
    answer('SupervisionProjects/Get/7', PROJECT);
    answer('SupervisionTenders/Defaults', defaults(2));
    fixture.detectChanges();
    expect(c.form.dirty).toBe(false);
    c.save();
    const body = sent('PUT', 'SupervisionTenders/Update/5').request.body;
    expect(body).toMatchObject({
      docsPassScore: 45,
      rowVersion: 'r1',
      items: [{ boqItemId: 9, quantity: 4 }],
      criteria: [{ phase: 1, title: 'سابقة أعمال', maxScore: 80, isMandatory: false }],
    });
  });

  it('hides the estimate from who may not see it, and does not send it', () => {
    const view = open({
      id: 0,
      query: { project: '7' },
      permissions: ['CreateSupervisionTender', 'ViewSupervisionProjects'],
    });
    view.answer('SupervisionProjects/Get/7', PROJECT);
    view.answer('SupervisionTenders/Defaults', defaults(2));
    view.fixture.detectChanges();
    expect(view.text()).not.toContain('الكلفة التقديرية');
    view.c.form.patchValue({ title: 'س', requestingParty: 'ص', maxDurationDays: 5 });
    view.c.save();
    expect(view.sent('POST', 'SupervisionTenders/Create').request.body).not.toHaveProperty(
      'estimatedValue',
    );
  });
});
