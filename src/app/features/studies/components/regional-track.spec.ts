import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from '@core/services/auth.service';
import { ConfirmService } from '@shared/ui/confirm.service';
import { ToastService } from '@shared/ui/toast.service';
import { StudyAccess } from '../data-access/study-access';
import { of } from 'rxjs';
import { LookupsService } from '@core/services/lookups.service';
import { StudyChain } from '../data-access/studies.models';
import { StudyDocumentsService } from '../data-access/study-documents.service';
import { StudyLookupsService } from '../data-access/study-lookups.service';
import { routeNote } from '../utils/route-note';
import { StudyStartOrderFormDialog } from './start-order-form-dialog';
import { StudyBranchesPanel } from './study-branches-panel';
import { StudyChainView } from './study-chain';

const CHAIN = {
  requestId: 3, requestNumber: '12', requestStatus: 3, track: 2, assignmentId: null, assignmentNumber: null, assignmentStatus: null,
  responseId: null, responseStatus: null, startOrderId: null, startOrderNumber: null, startOrderStatus: null,
  projectId: null, projectCode: null, projectStatus: null
} as StudyChain;

describe('regional study track', () => {
  it('shows the full chain, and the short one only for a legacy referral project', () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(StudyChainView);
    fixture.componentRef.setInput('chain', CHAIN);
    expect(fixture.componentInstance.steps().map(s => s.key)).toContain('assignments');
    fixture.componentRef.setInput('chain', { ...CHAIN, projectId: 8, projectCode: '1-26-N-12-4' });
    expect(fixture.componentInstance.steps().map(s => s.key)).toEqual(['requests', 'project']);
  });

  it('points an approved request to the assignment issued by coordination', () => {
    const request = { status: 3, approvals: [], chain: CHAIN };
    const note = routeNote('requests', request)!;
    expect(note.title).toContain('التكليف الداخلي');
    expect(note.text).toContain('التنسيق والارتباط');
    const legacy = routeNote('requests', { ...request, chain: { ...CHAIN, projectId: 8, projectCode: '1-26-N-12-4' } })!;
    expect(legacy.link).toBe('/studies/projects/8');
  });

  it('locks the start order competent department to coordination and picks its head as manager', () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [
      { provide: AuthService, useValue: { hasPermission: () => false } },
      { provide: LookupsService, useValue: { departments: () => of([{ id: 5, name: 'التنسيق والارتباط', branchId: 7 }]) } },
      { provide: StudyLookupsService, useValue: {
        employees: () => of([{ id: 30, fullName: 'موظف', departmentId: 9, departmentName: 'التخطيط' }]),
        coordinationHeads: () => of([{ id: 21, fullName: 'رئيس التنسيق', departmentName: 'التنسيق والارتباط', jobTitle: null }]),
        lookup: () => of([])
      } },
      { provide: StudyDocumentsService, useValue: { create: vi.fn(() => of({ id: 1 })) } }
    ] });
    const fixture = TestBed.createComponent(StudyStartOrderFormDialog);
    fixture.componentRef.setInput('parent', { diwanTransactionId: 4, branchId: 7, proposedManagerUserId: 30, track: 2, followingDepartmentId: 5 });
    fixture.detectChanges();
    const dialog = fixture.componentInstance;
    expect(dialog.form.controls.competentDepartmentId.disabled).toBe(true);
    expect(dialog.form.controls.competentDepartmentId.value).toBe(5);
    expect(dialog.managers().map(m => m.id)).toEqual([21]);
    expect(dialog.form.controls.projectManagerUserId.value).toBe(21);
    dialog.form.controls.studyDeadline.setValue('2026-12-31');
    dialog.save();
    const service = TestBed.inject(StudyDocumentsService) as unknown as { create: ReturnType<typeof vi.fn> };
    expect(service.create).toHaveBeenCalledWith('startOrders', expect.objectContaining({ competentDepartmentId: 5, projectManagerUserId: 21, engineers: [] }));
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
