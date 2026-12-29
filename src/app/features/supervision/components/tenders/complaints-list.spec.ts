import { TestBed } from '@angular/core/testing';
import { ConfirmService } from '@shared/ui/confirm.service';
import { SupervisionComplaint } from '../../data-access/supervision.models';
import { paged, supervisionTest } from '../../testing/supervision-testing';
import { bidSample, tenderSample } from '../../testing/tender-samples';
import { ComplaintsList } from './complaints-list';

const complaint = (changes: Partial<SupervisionComplaint> = {}): SupervisionComplaint => ({
  id: 8,
  tenderId: 5,
  tenderNumber: 'TN-26-0005',
  tenderTitle: 'تمديدات كهربائية',
  projectId: 1,
  projectCode: 'P-1',
  projectStatus: 1,
  branchId: 2,
  contractorId: 4,
  contractorName: 'شركة البناء',
  filedAt: '2026-12-21T00:00:00',
  text: 'اعتراض على استبعاد العرض',
  decision: 1,
  decisionName: 'قيد النظر',
  decisionNote: null,
  decidedAt: null,
  decidedByName: null,
  createdByName: 'موظف',
  createdAt: '2026-12-21T10:00:00',
  rowVersion: 'c1',
  canEdit: true,
  canDelete: true,
  canDecide: true,
  ...changes,
});
const TENDER = tenderSample({
  status: 6,
  opensAt: '2026-12-15T09:00:00',
  bidsCount: 1,
  bids: [bidSample()],
  pendingComplaintsCount: 1,
  canAddComplaint: true,
});

describe('ComplaintsList', () => {
  function open(rows = [complaint()], inputs: Record<string, unknown> = { tender: TENDER }) {
    const t = supervisionTest();
    const view = t.create(ComplaintsList, inputs);
    t.answer('SupervisionComplaints/GetAll', paged(rows));
    view.fixture.detectChanges();
    const click = (label: string) => {
      view.button(label)!.click();
      view.fixture.detectChanges();
    };
    const submit = () => {
      view.el.querySelector('form')!.dispatchEvent(new Event('submit'));
      view.fixture.detectChanges();
    };
    const type = (selector: string, value: string) => {
      const field = view.el.querySelector<HTMLTextAreaElement>(selector)!;
      field.value = value;
      field.dispatchEvent(new Event('input'));
    };
    return { ...t, ...view, click, submit, type };
  }

  it('says that a pending complaint keeps the prices closed', () => {
    expect(open().text()).toContain('لا يُفتح المالي قبل البت فيها');
  });

  it('records the complaint of a bidder in the tender', () => {
    const { c, click, submit, type, text, http, sent, fixture } = open([]);
    let changed = 0;
    c.changed.subscribe(() => changed++);
    click('+ تسجيل تظلم');
    submit();
    http.expectNone((r) => r.method === 'POST');
    expect(text()).toContain('اختر المقاول');
    expect(text()).toContain('اكتب نص التظلم');
    const dialog = fixture.debugElement.query(
      (n) => n.name === 'app-complaint-form-dialog',
    ).componentInstance;
    dialog.form.patchValue({ contractorId: 4, filedAt: '2026-12-21' });
    type('textarea', ' اعتراض ');
    submit();
    const request = sent('POST', 'SupervisionComplaints/Create');
    expect(request.request.body).toEqual({
      tenderId: 5,
      contractorId: 4,
      filedAt: '2026-12-21',
      text: 'اعتراض',
      rowVersion: null,
    });
    request.flush(complaint());
    expect(changed).toBe(1);
  });

  it('accepts a complaint, warning that the bid keeps its result', () => {
    const { click, submit, type, text, sent, fixture, button } = open();
    click('شركة البناء');
    click('قبول');
    expect(text()).toContain('القبول لا يغيّر نتيجة العرض وحده');
    type('textarea', 'تُعاد دراسة وثائقه');
    submit();
    const request = sent('PUT', 'SupervisionComplaints/Decide/8');
    expect(request.request.body).toMatchObject({ decision: 2, note: 'تُعاد دراسة وثائقه' });
    expect(request.request.body.decidedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    request.flush(
      complaint({ decision: 2, decisionName: 'مقبول', canEdit: false, canDelete: false }),
    );
    fixture.detectChanges();
    expect(button('قبول')).toBeUndefined();
    expect(button('تراجع عن القرار')).toBeDefined();
  });

  it('undoes a decision with its reason, without a date', () => {
    const decided = complaint({ decision: 3, decisionName: 'مرفوض', canEdit: false });
    const { click, submit, type, el, sent } = open([decided]);
    click('شركة البناء');
    click('تراجع عن القرار');
    expect(el.querySelector('app-complaint-decision-dialog app-date-input')).toBeNull();
    type('textarea', 'سُجّل على غير صاحبه');
    submit();
    expect(sent('PUT', 'SupervisionComplaints/Decide/8').request.body).toEqual({
      decision: 1,
      note: 'سُجّل على غير صاحبه',
      decidedAt: null,
      rowVersion: 'c1',
    });
  });

  it('deletes a complaint after asking', async () => {
    const { click, sent, fixture, el } = open();
    vi.spyOn(TestBed.inject(ConfirmService), 'ask').mockResolvedValue(true);
    click('شركة البناء');
    click('حذف');
    await Promise.resolve();
    sent('DELETE', 'SupervisionComplaints/Delete/8').flush(null);
    fixture.detectChanges();
    expect(el.querySelector('app-complaint-dialog')).toBeNull();
  });

  it('names the tender in the page of all complaints, with no button to add', () => {
    const { text, button } = open([complaint()], {});
    expect(text()).toContain('TN-26-0005');
    expect(button('+ تسجيل تظلم')).toBeUndefined();
  });
});
