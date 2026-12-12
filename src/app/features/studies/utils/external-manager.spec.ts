import { FormBuilder } from '@angular/forms';
import { externalManagerText, externalManagerValue, externalPartyNeedsName } from './external-manager';

describe('externalManager', () => {
  it('shows nothing without a name, even with a party', () => {
    expect(externalManagerText(null)).toBe('');
    expect(externalManagerText({})).toBe('');
    expect(externalManagerText({ externalManagerName: '  ', externalManagerParty: 'مكتب' })).toBe('');
  });

  it('joins name and party', () => {
    expect(externalManagerText({ externalManagerName: ' سامر ' })).toBe('سامر');
    expect(externalManagerText({ externalManagerName: 'سامر', externalManagerParty: 'مكتب الهدى الاستشاري' })).toBe('سامر — مكتب الهدى الاستشاري');
  });

  it('sends trimmed values and drops a party without a name', () => {
    expect(externalManagerValue({ externalManagerName: ' سامر ', externalManagerParty: ' مكتب ' }))
      .toEqual({ externalManagerName: 'سامر', externalManagerParty: 'مكتب' });
    expect(externalManagerValue({ externalManagerName: '', externalManagerParty: 'مكتب' }))
      .toEqual({ externalManagerName: null, externalManagerParty: null });
  });

  it('flags a party typed without a name', () => {
    const fb = new FormBuilder().nonNullable;
    const form = fb.group({ externalManagerName: [''], externalManagerParty: [''] }, { validators: externalPartyNeedsName });
    expect(form.valid).toBe(true);
    form.patchValue({ externalManagerParty: 'مكتب' });
    expect(form.hasError('externalParty')).toBe(true);
    form.patchValue({ externalManagerName: 'سامر' });
    expect(form.valid).toBe(true);
  });
});
