import { FormBuilder } from '@angular/forms';
import {
  OUTSIDE_MANAGER,
  managerChoice,
  managerLabel,
  managerPayload,
  managerPrintName,
  outsideManagerNeedsName,
} from './external-manager';

describe('outside manager', () => {
  it('reads a saved employee, an outside name, or nothing into the form', () => {
    expect(managerChoice(7, null)).toEqual({ userId: 7, name: '' });
    expect(managerChoice(null, ' سامر الأحمد ')).toEqual({
      userId: OUTSIDE_MANAGER,
      name: 'سامر الأحمد',
    });
    expect(managerChoice(null, '  ')).toEqual({ userId: 0, name: '' });
  });

  it('sends the employee or the name, never both', () => {
    expect(managerPayload(7, 'سامر')).toEqual({ userId: 7, outsideName: null });
    expect(managerPayload(OUTSIDE_MANAGER, ' سامر ')).toEqual({
      userId: null,
      outsideName: 'سامر',
    });
    expect(managerPayload(0, '')).toEqual({ userId: null, outsideName: null });
  });

  it('asks for a name when «من خارج النظام» is picked', () => {
    const form = new FormBuilder().nonNullable.group(
      { managerUserId: [0], name: [''] },
      { validators: outsideManagerNeedsName('managerUserId', 'name') },
    );
    expect(form.valid).toBe(true);
    form.patchValue({ managerUserId: OUTSIDE_MANAGER });
    expect(form.hasError('outsideName')).toBe(true);
    form.patchValue({ name: 'سامر' });
    expect(form.valid).toBe(true);
  });

  it('labels an outside manager on screen and prints the name alone', () => {
    expect(managerLabel('باسل', 3, null)).toBe('باسل');
    expect(managerLabel('سامر', null, 'سامر')).toBe('سامر (من خارج النظام)');
    expect(managerLabel('', null, null)).toBe('');
    expect(managerPrintName('', 'سامر')).toBe('سامر');
    expect(managerPrintName('باسل', null)).toBe('باسل');
  });
});
