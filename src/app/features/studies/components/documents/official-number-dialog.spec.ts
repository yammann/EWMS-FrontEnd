import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { StudyRequest } from '../../data-access/studies.models';
import { StudyOfficialNumberDialog } from './official-number-dialog';

describe('StudyOfficialNumberDialog', () => {
  it('sends the official number and refuses XXX or symbols', () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(StudyOfficialNumberDialog);
    fixture.componentRef.setInput('request', {
      id: 10,
      mainBeneficiary: 'الجهة',
      rowVersion: 'v',
    } as StudyRequest);
    fixture.detectChanges();
    const dialog = fixture.componentInstance,
      http = TestBed.inject(HttpTestingController);
    for (const bad of ['xxx', '15.2']) {
      dialog.form.controls.requestNumber.setValue(bad);
      dialog.save();
    }
    http.expectNone('/api/StudyRequests/OfficialNumber/10');
    dialog.form.controls.requestNumber.setValue(' 15/ب ');
    dialog.save();
    const put = http.expectOne('/api/StudyRequests/OfficialNumber/10');
    expect(put.request.method).toBe('PUT');
    expect(put.request.body).toEqual({ requestNumber: '15/ب', rowVersion: 'v' });
    put.flush({ id: 10 });
    http.verify();
  });
});
