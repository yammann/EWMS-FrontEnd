import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { StudyDiwanTransaction } from '../../data-access/studies.models';
import { StudyDiwanActionDialog } from './diwan-action-dialog';
import { StudyDiwanFormDialog } from './diwan-form-dialog';

const TRANSACTION = {
  id: 4,
  transactionNumber: 'DWN-26-0001',
  responseId: 3,
  responseNumber: 'RSP-26-0001',
  stage: 1,
  rowVersion: 'v',
  dispatchNumber: '7',
  dispatchDate: '2026-11-20',
  replyNumber: null,
  replyDate: null,
  notes: null,
} as unknown as StudyDiwanTransaction;

function setup() {
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
}

describe('Diwan dialogs', () => {
  afterEach(() => TestBed.inject(HttpTestingController).verify());

  it('saves the reply reference without any central decision', () => {
    setup();
    const fixture = TestBed.createComponent(StudyDiwanFormDialog);
    fixture.componentRef.setInput('transaction', TRANSACTION);
    fixture.detectChanges();
    const dialog = fixture.componentInstance;
    dialog.form.patchValue({ replyNumber: ' 55 ', replyDate: '2026-11-19' });
    dialog.save();
    TestBed.inject(HttpTestingController).expectNone('/api/StudyDiwanTransactions/Update/4');
    dialog.form.controls.replyDate.setValue('2026-11-28');
    dialog.save();
    const request = TestBed.inject(HttpTestingController).expectOne(
      '/api/StudyDiwanTransactions/Update/4',
    );
    expect(request.request.body).toEqual({
      responseId: 3,
      dispatchNumber: '7',
      dispatchDate: '2026-11-20',
      replyNumber: '55',
      replyDate: '2026-11-28',
      replyIsVerbal: false,
      notes: null,
      rowVersion: 'v',
    });
    expect(request.request.body).not.toHaveProperty('centralDecision');
    request.flush(TRANSACTION);
  });

  it('saves a verbal reply with its date and no number', () => {
    setup();
    const fixture = TestBed.createComponent(StudyDiwanFormDialog);
    fixture.componentRef.setInput('transaction', TRANSACTION);
    fixture.detectChanges();
    const dialog = fixture.componentInstance;
    dialog.form.patchValue({ replyNumber: '#55', replyDate: '2026-11-28' });
    dialog.form.controls.replyIsVerbal.setValue(true);
    expect(dialog.form.controls.replyNumber.disabled).toBe(true);
    expect(dialog.form.valid).toBe(true);
    dialog.save();
    const request = TestBed.inject(HttpTestingController).expectOne(
      '/api/StudyDiwanTransactions/Update/4',
    );
    expect(request.request.body).toMatchObject({
      replyNumber: null,
      replyDate: '2026-11-28',
      replyIsVerbal: true,
    });
    request.flush(TRANSACTION);
  });

  it('opens a saved verbal reply with the number field disabled', () => {
    setup();
    const fixture = TestBed.createComponent(StudyDiwanFormDialog);
    fixture.componentRef.setInput('transaction', {
      ...TRANSACTION,
      replyIsVerbal: true,
      replyDate: '2026-11-28',
    });
    fixture.detectChanges();
    const dialog = fixture.componentInstance;
    expect(dialog.verbal()).toBe(true);
    expect(dialog.form.controls.replyNumber.disabled).toBe(true);
  });

  it('rejects symbols in the dispatch and reply numbers', () => {
    setup();
    const fixture = TestBed.createComponent(StudyDiwanFormDialog);
    fixture.componentRef.setInput('transaction', TRANSACTION);
    fixture.detectChanges();
    const { dispatchNumber, replyNumber } = fixture.componentInstance.form.controls;
    dispatchNumber.setValue('7.1');
    replyNumber.setValue('#55');
    expect(dispatchNumber.hasError('lettersAndDigits')).toBe(true);
    expect(replyNumber.hasError('lettersAndDigits')).toBe(true);
    replyNumber.setValue('55/ب');
    expect(replyNumber.valid).toBe(true);
  });

  it('starts a new round with an empty dispatch', () => {
    setup();
    const fixture = TestBed.createComponent(StudyDiwanFormDialog);
    fixture.componentRef.setInput('transaction', { ...TRANSACTION, stage: 8, replyNumber: '55' });
    fixture.detectChanges();
    expect(fixture.componentInstance.form.controls.dispatchNumber.value).toBe('');
    expect(fixture.nativeElement.querySelector('[formControlName=replyNumber]')).toBeNull();
  });

  it('requires a decision, and a reason only when the head refers a rejection', () => {
    setup();
    const fixture = TestBed.createComponent(StudyDiwanActionDialog);
    fixture.componentRef.setInput('mode', 'refer');
    fixture.componentRef.setInput('transaction', TRANSACTION);
    fixture.detectChanges();
    const dialog = fixture.componentInstance;
    dialog.save();
    dialog.form.controls.choice.setValue(2);
    dialog.save();
    TestBed.inject(HttpTestingController).expectNone('/api/StudyDiwanTransactions/Refer/4');
    dialog.form.controls.choice.setValue(1);
    dialog.save();
    const request = TestBed.inject(HttpTestingController).expectOne(
      '/api/StudyDiwanTransactions/Refer/4',
    );
    expect(request.request.body).toEqual({ centralDecision: 1, note: null, rowVersion: 'v' });
    request.flush(TRANSACTION);
  });

  it('always requires a reason when choosing the revision kind', () => {
    setup();
    const fixture = TestBed.createComponent(StudyDiwanActionDialog);
    fixture.componentRef.setInput('mode', 'revision');
    fixture.componentRef.setInput('transaction', TRANSACTION);
    fixture.detectChanges();
    const dialog = fixture.componentInstance;
    dialog.form.controls.choice.setValue(1);
    dialog.save();
    TestBed.inject(HttpTestingController).expectNone(
      '/api/StudyDiwanTransactions/RequestRevision/4',
    );
    dialog.form.controls.text.setValue('المدة');
    dialog.save();
    const request = TestBed.inject(HttpTestingController).expectOne(
      '/api/StudyDiwanTransactions/RequestRevision/4',
    );
    expect(request.request.body).toEqual({ kind: 1, reason: 'المدة', rowVersion: 'v' });
    request.flush(TRANSACTION);
  });
});
