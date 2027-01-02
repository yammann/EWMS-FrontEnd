import { supervisionTest } from '../../testing/supervision-testing';
import { SupervisionTermsPanel } from './terms-panel';

const TERMS = {
  dailyPenaltyPercent: 0.1,
  penaltyDoublesEveryDays: null,
  penaltyCapPercent: 10,
  maxDelayDays: 60,
  finalGuaranteePercent: 5,
  retentionPercent: 5,
  changeLimitPercent: 25,
  warrantyMonths: 12,
};
const CONTRACTING = {
  minAnnouncementDays: 15,
  offerValidityDays: 30,
  docsPassScore: 60,
  technicalPassScore: 70,
  technicalWeightPercent: 60,
  objectionDays: 0,
  committeeValidityMonths: 3,
  stepTargetDays: 7,
};
const SETTINGS = {
  branchId: 1,
  branchName: 'فرع الإشراف',
  isSaved: false,
  terms: TERMS,
  staleProjectDays: 14,
  visitEntryDays: 3,
  contractorStartDays: 10,
  guaranteeFirstAlertDays: 30,
  guaranteeSecondAlertDays: 7,
  contracting: CONTRACTING,
  updatedByName: null,
  updatedAt: null,
  rowVersion: null,
  canEdit: true,
};

describe('SupervisionTermsPanel', () => {
  function open(settings: object = SETTINGS) {
    const t = supervisionTest();
    const view = t.create(SupervisionTermsPanel);
    t.answer('SupervisionSettings/Get', settings);
    view.fixture.detectChanges();
    return { ...t, ...view };
  }

  it('marks unsaved defaults and saves the whole form', () => {
    const { c, text, sent, fixture } = open();
    expect(text()).toContain('قيم مبدئية');
    c.form.controls.terms.patchValue({ dailyPenaltyPercent: 0.25, penaltyDoublesEveryDays: 30 });
    c.form.controls.contracting.patchValue({ objectionDays: 5, stepTargetDays: 10 });
    c.save();
    const request = sent('PUT', 'SupervisionSettings/Update');
    expect(request.request.body).toEqual({
      branchId: null,
      terms: { ...TERMS, dailyPenaltyPercent: 0.25, penaltyDoublesEveryDays: 30 },
      staleProjectDays: 14,
      visitEntryDays: 3,
      contractorStartDays: 10,
      guaranteeFirstAlertDays: 30,
      guaranteeSecondAlertDays: 7,
      contracting: { ...CONTRACTING, objectionDays: 5, stepTargetDays: 10 },
      rowVersion: null,
    });
    request.flush({ ...SETTINGS, isSaved: true, rowVersion: 'v1' });
    fixture.detectChanges();
    expect(text()).not.toContain('قيم مبدئية');
    expect(c.form.pristine).toBe(true);
  });

  it('refuses a second alert that is not closer than the first, and too many decimals', () => {
    const { c, http, text, fixture } = open();
    c.form.controls.guaranteeSecondAlertDays.setValue(30);
    c.save();
    fixture.detectChanges();
    expect(text()).toContain('أيامه أقل من أيام التنبيه الأول');
    c.form.controls.guaranteeSecondAlertDays.setValue(7);
    c.form.controls.terms.controls.penaltyCapPercent.setValue(10.125);
    c.save();
    http.expectNone('/api/SupervisionSettings/Update');
  });

  it('keeps the step deadline within what the server accepts', () => {
    const { c, http, text, fixture } = open();
    expect(text()).toContain('مهلة إنجاز كل خطوة في التعاقد');
    c.form.controls.contracting.controls.stepTargetDays.setValue(91);
    c.save();
    fixture.detectChanges();
    expect(text()).toContain('عدد أيام صحيح بين 1 و90');
    http.expectNone('/api/SupervisionSettings/Update');
  });

  it('is read only without the edit permission', () => {
    const { c, button } = open({ ...SETTINGS, isSaved: true, canEdit: false });
    expect(c.form.disabled).toBe(true);
    expect(button('حفظ الشروط')).toBeUndefined();
  });
});
