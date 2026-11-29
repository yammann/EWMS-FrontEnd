import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from '@core/services/auth.service';
import { ConfirmService } from '@shared/ui/confirm.service';
import { ToastService } from '@shared/ui/toast.service';
import { StudyAccess } from '../data-access/study-access';
import { StudyChain, StudyRequest } from '../data-access/studies.models';
import { routeNote } from '../utils/route-note';
import { StudyRegionalProjectFormDialog } from './regional-project-form-dialog';
import { StudyBranchesPanel } from './study-branches-panel';
import { StudyChainView } from './study-chain';

const CHAIN = {
  requestId: 3, requestNumber: '12', requestStatus: 3, track: 2, assignmentId: null, assignmentNumber: null, assignmentStatus: null,
  responseId: null, responseStatus: null, startOrderId: null, startOrderNumber: null, startOrderStatus: null,
  projectId: null, projectCode: null, projectStatus: null
} as StudyChain;

describe('regional study track', () => {
  it('shows only the request and the project in the chain', () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(StudyChainView);
    fixture.componentRef.setInput('chain', CHAIN);
    expect(fixture.componentInstance.steps().map(s => s.key)).toEqual(['requests', 'project']);
    fixture.componentRef.setInput('chain', { ...CHAIN, track: 1 });
    expect(fixture.componentInstance.steps().length).toBeGreaterThan(2);
  });

  it('points an approved request to the referral, then to its project', () => {
    const request = { status: 3, approvals: [], chain: CHAIN };
    expect(routeNote('requests', request)!.title).toContain('الإحالة إلى الفرع');
    const referred = routeNote('requests', { ...request, chain: { ...CHAIN, projectId: 8, projectCode: '1-26-N-12-4' } })!;
    expect(referred.link).toBe('/studies/projects/8');
  });

  it('requires the archive number only when the request lacks it, and sends the referral', () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(),
      { provide: AuthService, useValue: { hasPermission: () => false } }] });
    const fixture = TestBed.createComponent(StudyRegionalProjectFormDialog);
    fixture.componentRef.setInput('request', { id: 3, branchId: 7, requestNumber: '12', studyBranchName: 'الشمالية', adminArchiveNumber: null } as StudyRequest);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne('/api/StudyLookups/CoordinationHeads').flush([{ id: 21, fullName: 'رئيس التنسيق', departmentName: null, jobTitle: null }]);
    const dialog = fixture.componentInstance;
    dialog.form.patchValue({ name: ' مشروع ', referralDate: '2026-11-28', plannedStartDate: '2026-12-01', plannedEndDate: '2026-12-31' });
    dialog.save();
    http.expectNone('/api/StudyProjects/CreateRegional');
    dialog.form.controls.adminArchiveNumber.setValue(' 45 ');
    dialog.save();
    const create = http.expectOne('/api/StudyProjects/CreateRegional');
    expect(create.request.body).toEqual({
      requestId: 3, name: 'مشروع', referralDate: '2026-11-28', plannedStartDate: '2026-12-01', plannedEndDate: '2026-12-31',
      managerUserId: 21, adminArchiveNumber: '45'
    });
    create.flush({ id: 8 });
    http.verify();
  });

  it('locks the code and track of a used study branch and still sends them', async () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [
      provideHttpClient(), provideHttpClientTesting(),
      { provide: AuthService, useValue: { hasPermission: () => false } },
      { provide: StudyAccess, useValue: { can: signal({ createLookup: true, editLookup: true, deleteLookup: true }) } },
      { provide: ConfirmService, useValue: { ask: () => Promise.resolve(true) } },
      { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn(), show: vi.fn() } }
    ] });
    const fixture = TestBed.createComponent(StudyBranchesPanel);
    await fixture.whenStable();
    const http = TestBed.inject(HttpTestingController);
    const used = { id: 4, branchId: 1, branchName: 'الدراسات', code: 0, name: 'المركزية', track: 1, trackName: '', isActive: true, inUse: true, rowVersion: 'v' };
    http.expectOne('/api/StudyLookups/StudyBranches/GetAll').flush([used]);
    const panel = fixture.componentInstance;
    panel.crud.openEdit(used);
    expect(panel.form.controls.code.disabled).toBe(true);
    expect(panel.form.controls.track.disabled).toBe(true);
    panel.form.controls.name.setValue('المركزية 2');
    panel.save();
    const update = http.expectOne('/api/StudyLookups/StudyBranches/Update/4');
    expect(update.request.body).toEqual({ name: 'المركزية 2', code: 0, track: 1, isActive: true });
    update.flush(used);
    http.expectOne('/api/StudyLookups/StudyBranches/GetAll').flush([used]);
    http.verify();
  });
});
