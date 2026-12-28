import { supervisionTest } from '../../testing/supervision-testing';
import { ContractorFormDialog } from './contractor-form-dialog';

describe('ContractorFormDialog', () => {
  it('requires the kind and name, checks the phone, and sends blanks as null', () => {
    const { create, http, sent } = supervisionTest();
    const { c } = create(ContractorFormDialog);
    c.save();
    c.form.patchValue({ kind: 1, name: ' شركة البناء ', phone: '12345' });
    c.save();
    expect(c.form.controls.phone.invalid).toBe(true);
    http.expectNone('/api/SupervisionContractors/Create');

    c.form.patchValue({ phone: '0933 123-456' });
    const saved = vi.fn();
    c.saved.subscribe(saved);
    c.save();
    const request = sent('POST', 'SupervisionContractors/Create');
    expect(request.request.body).toMatchObject({
      kind: 1,
      name: 'شركة البناء',
      phone: '0933123456',
      companyName: null,
      commercialRegisterExpiry: null,
      rowVersion: null,
    });
    request.flush({ id: 8, name: 'شركة البناء' });
    expect(saved).toHaveBeenCalled();
  });
});
