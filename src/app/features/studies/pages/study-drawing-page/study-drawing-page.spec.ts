import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of } from 'rxjs';
import { AuthService } from '@core/services/auth.service';
import { StudyAccess } from '../../data-access/study-access';
import { StudyAttachmentsService } from '../../data-access/study-attachments.service';
import { StudyDocumentsService } from '../../data-access/study-documents.service';
import { StudyDrawingsService } from '../../data-access/study-drawings.service';
import { StudyLookupsService } from '../../data-access/study-lookups.service';
import { StudyProjectsService } from '../../data-access/study-projects.service';
import { ArchitecturalVersion, StudyDrawing } from '../../data-access/studies.models';
import { StudyDrawingPage } from './study-drawing-page';

const version = (id: number, over: Partial<ArchitecturalVersion> = {}): ArchitecturalVersion => ({
  id, drawingId: 30, versionNumber: id, label: `Draft-${id}`, versionDate: '2026-12-05', content: null,
  status: 3, statusName: 'معتمد', createdByName: 'منسق', createdAt: '2026-12-05', rowVersion: '',
  designApprovalId: null, designApprovalNumber: null, designApprovalDecision: null, ...over
});

const central: StudyDrawing = {
  id: 30, projectId: 2, projectCode: '0-26-N-12-4', kind: 1, kindName: 'معماري', name: 'المخطط المعماري', drawingNumber: 'A-01',
  drawingDate: '2026-12-05', description: null, departmentId: 5, departmentName: 'التصميم', officeId: null, officeName: null,
  preparedByUserId: 3, preparedByName: 'مهندس', basedOnVersionId: null, basedOnVersionLabel: null,
  status: 3, statusName: 'معتمد', createdAt: '2026-12-05', updatedAt: null, rowVersion: '',
  canEdit: false, canReview: false, isRegional: false, sourceBranchName: null,
  versions: [version(1, { designApprovalId: 8, designApprovalNumber: 'CDA-1' })]
};

/** مخطط مشروع فرع جغرافي: رفعه التنسيق كما ورد، فهو ونسخته معتمدان، ويبقى قابلاً للتصحيح */
const regional: StudyDrawing = {
  ...central, departmentName: 'التنسيق والارتباط', preparedByName: 'منسق', canEdit: true, isRegional: true, sourceBranchName: 'الشمالية',
  versions: [version(1)]
};

async function openDrawing(drawing: StudyDrawing) {
  TestBed.configureTestingModule({ providers: [
    provideRouter([{ path: 'studies/drawings/:id', component: StudyDrawingPage }]),
    { provide: StudyDrawingsService, useValue: { get: () => of(drawing) } },
    { provide: StudyProjectsService, useValue: { get: () => of({ id: 2, chain: null }) } },
    { provide: StudyDocumentsService, useValue: { activityLog: () => of([]) } },
    { provide: StudyAttachmentsService, useValue: { list: () => of([]) } },
    { provide: StudyLookupsService, useValue: { lookup: () => of([]) } },
    { provide: AuthService, useValue: { hasPermission: () => true } },
    { provide: StudyAccess, useValue: { can: () => ({
      viewDrawings: true, createVersion: true, deleteVersion: true, deleteDrawing: true, createDesignApproval: true, viewActivityLog: false
    }) } }
  ] });
  const harness = await RouterTestingHarness.create();
  await harness.navigateByUrl('/studies/drawings/30', StudyDrawingPage);
  const root = harness.routeNativeElement!;
  const headers = () => [...root.querySelectorAll('th')].map(t => t.textContent!.trim());
  const buttons = () => [...root.querySelectorAll('button')].map(b => (b.textContent ?? '').trim() || b.getAttribute('aria-label'));
  return { root, headers, buttons };
}

describe('StudyDrawingPage regional drawing (2026-12-05)', () => {
  it('shows where it came from and who uploaded it, without CDA or review', async () => {
    const { root, headers, buttons } = await openDrawing(regional);
    const text = root.textContent!;
    expect(text).toContain('ورد من');
    expect(text).toContain('فرع الدراسات الشمالية');
    expect(text).toContain('رفعه');
    expect(text).not.toContain('أعدّه');
    expect(headers()).not.toContain('CDA');
    expect(buttons()).not.toContain('إصدار CDA');
    expect(buttons()).not.toContain('مراجعة المخطط');
  });

  it('lets the uploader edit and delete an approved version and the approved drawing', async () => {
    const { root, buttons } = await openDrawing(regional);
    expect(buttons()).toContain('حذف النسخة');
    expect(root.querySelector('tbody .cell-actions')!.textContent).toContain('تعديل');
    expect(root.querySelector('.danger-zone')).not.toBeNull();
  });

  it('keeps the central drawing as it was: CDA column, approved version locked', async () => {
    const { root, headers, buttons } = await openDrawing(central);
    expect(headers()).toContain('CDA');
    expect(root.textContent).toContain('أعدّه');
    expect(root.textContent).not.toContain('ورد من');
    expect(buttons()).not.toContain('حذف النسخة');
    expect(root.querySelector('.danger-zone')).toBeNull();
  });
});
