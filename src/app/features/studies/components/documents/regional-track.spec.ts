import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from '@core/services/auth.service';
import { ConfirmService } from '@shared/ui/confirm.service';
import { ToastService } from '@shared/ui/toast.service';
import { StudyAccess } from '../../data-access/study-access';
import { of } from 'rxjs';
import { LookupsService } from '@core/services/lookups.service';
import { StudyChain, StudyDrawing, StudyProject } from '../../data-access/studies.models';
import { StudyDocumentsService } from '../../data-access/study-documents.service';
import { StudyDrawingsService } from '../../data-access/study-drawings.service';
import { StudyDrawingFormDialog } from '../drawings/drawing-form-dialog';
import { StudyLookupsService } from '../../data-access/study-lookups.service';
import { routeNote } from '../../utils/route-note';
import { StudyAssignmentFormDialog } from './assignment-form-dialog';
import { StudyProjectsService } from '../../data-access/study-projects.service';
import { StudyStageFormDialog } from '../project/stage-form-dialog';
import { StudyTaskFormDialog } from '../project/task-form-dialog';
import { StudyStartOrderFormDialog } from './start-order-form-dialog';
import { StudyBranchesPanel } from '../settings/study-branches-panel';
import { StudyChainView } from '../chain/study-chain';

const CHAIN = {
  requestId: 3,
  requestNumber: '12',
  requestStatus: 3,
  track: 2,
  assignmentId: null,
  assignmentNumber: null,
  assignmentStatus: null,
  responseId: null,
  responseStatus: null,
  startOrderId: null,
  startOrderNumber: null,
  startOrderStatus: null,
  projectId: null,
  projectCode: null,
  projectStatus: null,
} as StudyChain;

describe('regional study track', () => {
  it('shows the full chain, and the short one only for a legacy referral project', () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(StudyChainView);
    fixture.componentRef.setInput('chain', CHAIN);
    expect(fixture.componentInstance.steps().map((s) => s.key)).toContain('assignments');
    fixture.componentRef.setInput('chain', { ...CHAIN, projectId: 8, projectCode: '1-26-N-12-4' });
    expect(fixture.componentInstance.steps().map((s) => s.key)).toEqual(['requests', 'project']);
  });

  it('points an approved request to the assignment issued by project management, followed by coordination', () => {
    const request = { status: 3, approvals: [], chain: CHAIN };
    const note = routeNote('requests', request)!;
    expect(note.title).toContain('التكليف الداخلي');
    expect(note.text).toContain('إدارة المشاريع');
    expect(note.text).toContain('قسمه المتابع قسم التنسيق والارتباط');
    const legacy = routeNote('requests', {
      ...request,
      chain: { ...CHAIN, projectId: 8, projectCode: '1-26-N-12-4' },
    })!;
    expect(legacy.link).toBe('/studies/projects/8');
  });

  it('locks the start order competent department to coordination and picks its head as manager', () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: { hasPermission: () => false } },
        {
          provide: LookupsService,
          useValue: { departments: () => of([{ id: 5, name: 'التنسيق والارتباط', branchId: 7 }]) },
        },
        {
          provide: StudyLookupsService,
          useValue: {
            employees: () =>
              of([{ id: 30, fullName: 'موظف', departmentId: 9, departmentName: 'التخطيط' }]),
            coordinationHeads: () =>
              of([
                {
                  id: 21,
                  fullName: 'رئيس التنسيق',
                  departmentId: 5,
                  departmentName: 'التنسيق والارتباط',
                  jobTitle: null,
                },
              ]),
            lookup: () => of([]),
          },
        },
        { provide: StudyDocumentsService, useValue: { create: vi.fn(() => of({ id: 1 })) } },
      ],
    });
    const fixture = TestBed.createComponent(StudyStartOrderFormDialog);
    fixture.componentRef.setInput('parent', {
      diwanTransactionId: 4,
      branchId: 7,
      proposedManagerUserId: 30,
      track: 2,
      followingDepartmentId: 5,
    });
    fixture.detectChanges();
    const dialog = fixture.componentInstance;
    expect(dialog.form.controls.competentDepartmentId.disabled).toBe(true);
    expect(dialog.form.controls.competentDepartmentId.value).toBe(5);
    expect(dialog.managers().map((m) => m.id)).toEqual([21]);
    expect(dialog.form.controls.projectManagerUserId.value).toBe(21);
    dialog.form.controls.studyDeadline.setValue('2026-12-31');
    dialog.save();
    const service = TestBed.inject(StudyDocumentsService) as unknown as {
      create: ReturnType<typeof vi.fn>;
    };
    expect(service.create).toHaveBeenCalledWith(
      'startOrders',
      expect.objectContaining({
        competentDepartmentId: 5,
        projectManagerUserId: 21,
        engineers: [],
      }),
    );
  });

  it('limits the regional assignment following department to coordination by id, not by name', () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: { hasPermission: () => false } },
        // قسمان بالاسم نفسه في الفرع: الرقم وحده يميّز قسم التنسيق والارتباط
        {
          provide: LookupsService,
          useValue: {
            departments: () =>
              of([
                { id: 5, name: 'التنسيق والارتباط', branchId: 7 },
                { id: 6, name: 'التنسيق والارتباط', branchId: 7 },
                { id: 9, name: 'التخطيط', branchId: 7 },
                { id: 11, name: 'التنسيق والارتباط', branchId: 8 },
              ]),
          },
        },
        {
          provide: StudyLookupsService,
          useValue: {
            coordinationHeads: () =>
              of([
                {
                  id: 21,
                  fullName: 'رئيس التنسيق',
                  departmentId: 5,
                  departmentName: 'التنسيق والارتباط',
                  jobTitle: null,
                },
              ]),
          },
        },
        {
          provide: StudyDocumentsService,
          useValue: { previewProjectCode: () => of({ projectCode: '3-26-N-12-4' }) },
        },
      ],
    });
    const fixture = TestBed.createComponent(StudyAssignmentFormDialog);
    fixture.componentRef.setInput('parent', {
      requestId: 3,
      requestNumber: '12',
      mainBeneficiary: 'جهة',
      branchId: 7,
      adminArchiveNumber: '4',
      track: 2,
    });
    fixture.detectChanges();
    const dialog = fixture.componentInstance;
    expect(dialog.departments().map((d) => d.id)).toEqual([5]);
    expect(dialog.form.controls.followingDepartmentId.value).toBe(5);
  });

  describe('drawings of a regional project (uploaded by coordination, approved on upload — 2026-12-05)', () => {
    const project = {
      id: 2,
      code: '3-26-N-12-4',
      track: 2,
      branchId: 7,
      studyBranchName: 'الشمالية',
      departments: [
        { departmentId: 9, departmentName: 'التخطيط' },
        { departmentId: 5, departmentName: 'التنسيق والارتباط' },
      ],
    } as StudyProject;

    const open = (orgWide: boolean, drawing: StudyDrawing | null = null) => {
      TestBed.resetTestingModule();
      const create = vi.fn(() => of({ id: 40 })),
        update = vi.fn(() => of({ id: 41 }));
      const coordinationHeads = vi.fn(() =>
        of([
          {
            id: 21,
            fullName: 'رئيس التنسيق',
            departmentId: 5,
            departmentName: 'التنسيق والارتباط',
            jobTitle: null,
          },
        ]),
      );
      TestBed.configureTestingModule({
        providers: [
          { provide: AuthService, useValue: { hasPermission: () => orgWide } },
          { provide: StudyDrawingsService, useValue: { create, update } },
          { provide: StudyLookupsService, useValue: { coordinationHeads } },
        ],
      });
      const fixture = TestBed.createComponent(StudyDrawingFormDialog);
      fixture.componentRef.setInput('project', project);
      fixture.componentRef.setInput('drawing', drawing);
      fixture.componentRef.setInput('basis', [{ id: 4, label: 'Draft-1' }]);
      fixture.detectChanges();
      return { fixture, dialog: fixture.componentInstance, create, update, coordinationHeads };
    };

    it('lets an organization-wide user issue it only from the coordination department of the project branch', () => {
      const { fixture, dialog, create, coordinationHeads } = open(true);
      expect(coordinationHeads).toHaveBeenCalledWith(7);
      expect(dialog.issuers().map((d) => d.departmentId)).toEqual([5]);
      expect(dialog.coordinationOnly()).toBe(true);
      expect(dialog.form.controls.departmentId.value).toBe(5);
      expect(fixture.nativeElement.textContent).toContain(
        'يرفع قسم التنسيق والارتباط المخطط كما ورد من فرع الدراسات الشمالية',
      );

      dialog.form.patchValue({ name: 'المخطط المعماري', drawingNumber: 'A-01' });
      dialog.save();
      expect(create).toHaveBeenCalledWith(
        expect.objectContaining({ projectId: 2, kind: 1, departmentId: 5 }),
      );
    });

    it('edits an approved regional drawing without a status field and sends no status', () => {
      const drawing = {
        id: 41,
        projectId: 2,
        kind: 2,
        name: 'الإنشائي',
        drawingNumber: 'S-01',
        drawingDate: '2026-12-05',
        description: null,
        basedOnVersionId: 4,
        status: 3,
        rowVersion: 'rv',
        isRegional: true,
        sourceBranchName: 'الشمالية',
      } as StudyDrawing;
      const { fixture, dialog, update, coordinationHeads } = open(false, drawing);
      expect(coordinationHeads).not.toHaveBeenCalled();
      expect(
        fixture.nativeElement.querySelector('app-select[formcontrolname="status"]'),
      ).toBeNull();

      dialog.save();
      const body = (update.mock.calls[0] as unknown[])[1] as Record<string, unknown>;
      expect(body).toEqual(expect.objectContaining({ basedOnVersionId: 4, rowVersion: 'rv' }));
      expect('status' in body).toBe(false);
    });
  });

  it('adds a work stage by typed name, unique in the project, with coordination responsible on a regional project', () => {
    TestBed.resetTestingModule();
    const createStage = vi.fn(() => of({ id: 9 }));
    TestBed.configureTestingModule({
      providers: [{ provide: StudyProjectsService, useValue: { createStage } }],
    });
    const fixture = TestBed.createComponent(StudyStageFormDialog);
    const docStage = { id: 1, name: 'معاملة الديوان', linkedDocument: 5 };
    fixture.componentRef.setInput('project', {
      id: 2,
      code: '3-26-N-12-4',
      track: 2,
      stages: [docStage],
      departments: [{ departmentId: 5, departmentName: 'التنسيق والارتباط' }],
    });
    fixture.detectChanges();
    const dialog = fixture.componentInstance;
    expect(dialog.coordinationName()).toBe('التنسيق والارتباط');
    expect(
      fixture.nativeElement.querySelector('app-select[formcontrolname="responsibleDepartmentId"]'),
    ).toBeNull();

    dialog.form.controls.name.setValue(' معاملة الديوان ');
    expect(dialog.form.controls.name.hasError('duplicate')).toBe(true);
    dialog.form.controls.name.setValue('  التصميم الأولي ');
    dialog.save();
    expect(createStage).toHaveBeenCalledWith(
      expect.objectContaining({
        projectId: 2,
        name: 'التصميم الأولي',
        responsibleDepartmentId: null,
      }),
    );
  });

  it('lets quality assign a quality-stage task to any participating department or team member', () => {
    const departments = [
      {
        departmentId: 5,
        departmentName: 'ضبط الجودة',
        offices: [],
        members: [{ userId: 50, fullName: 'مراجع' }],
      },
      {
        departmentId: 9,
        departmentName: 'التصميم',
        offices: [{ id: 90, name: 'مكتب الإنشائي' }],
        members: [{ userId: 91, fullName: 'مهندس' }],
      },
    ];
    const open = (isQualityControl: boolean) => {
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        providers: [
          { provide: StudyProjectsService, useValue: { createTask: vi.fn(() => of({ id: 1 })) } },
        ],
      });
      const fixture = TestBed.createComponent(StudyTaskFormDialog);
      fixture.componentRef.setInput('project', { id: 2, departments });
      fixture.componentRef.setInput('stage', {
        id: 7,
        name: 'مراجعة الجودة',
        responsibleDepartmentId: 5,
        responsibleDepartmentName: 'ضبط الجودة',
        isQualityControl,
      });
      fixture.detectChanges();
      return fixture.componentInstance;
    };
    const quality = open(true);
    expect(quality.departments().map((d) => d.departmentId)).toEqual([5, 9]);
    expect(quality.members().map((m) => m.userId)).toEqual([50, 91]);
    expect(quality.form.controls.departmentId.value).toBe(0);

    const work = open(false);
    expect(work.departments().map((d) => d.departmentId)).toEqual([5]);
    expect(work.form.controls.departmentId.value).toBe(5);
  });

  it('locks the code and track of a used study branch and still sends them', async () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: { hasPermission: () => false } },
        {
          provide: StudyAccess,
          useValue: { can: signal({ createLookup: true, editLookup: true, deleteLookup: true }) },
        },
        { provide: ConfirmService, useValue: { ask: () => Promise.resolve(true) } },
        { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn(), show: vi.fn() } },
      ],
    });
    const fixture = TestBed.createComponent(StudyBranchesPanel);
    await fixture.whenStable();
    const http = TestBed.inject(HttpTestingController);
    const used = {
      id: 4,
      branchId: 1,
      branchName: 'الدراسات',
      code: 0,
      name: 'المركزية',
      track: 1,
      trackName: '',
      isActive: true,
      inUse: true,
      rowVersion: 'v',
    };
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
