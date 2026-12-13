import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of } from 'rxjs';
import { AuthService } from '@core/services/auth.service';
import { ConfirmService } from '@shared/ui/confirm.service';
import { StudyAccess } from '../../data-access/study-access';
import { StudyAttachmentsService } from '../../data-access/study-attachments.service';
import { StudyDocumentsService } from '../../data-access/study-documents.service';
import { StudyDrawingsService } from '../../data-access/study-drawings.service';
import { StudyLookupsService } from '../../data-access/study-lookups.service';
import { StudyProjectsService } from '../../data-access/study-projects.service';
import {
  ArchitecturalVersion,
  StudyAttachment,
  StudyDrawing,
} from '../../data-access/studies.models';
import { StudyDrawingPage } from './study-drawing-page';

const version = (id: number, over: Partial<ArchitecturalVersion> = {}): ArchitecturalVersion => ({
  id,
  drawingId: 30,
  versionNumber: id,
  label: `Draft-${id}`,
  versionDate: '2026-12-05',
  content: null,
  status: 3,
  statusName: 'معتمد',
  createdByName: 'منسق',
  createdAt: '2026-12-05',
  rowVersion: '',
  designApprovalId: null,
  designApprovalNumber: null,
  designApprovalDecision: null,
  ...over,
});

const central: StudyDrawing = {
  id: 30,
  projectId: 2,
  projectCode: '0-26-N-12-4',
  kind: 1,
  kindName: 'معماري',
  name: 'المخطط المعماري',
  drawingNumber: 'A-01',
  drawingDate: '2026-12-05',
  description: null,
  departmentId: 5,
  departmentName: 'التصميم',
  officeId: null,
  officeName: null,
  preparedByUserId: 3,
  preparedByName: 'مهندس',
  basedOnVersionId: null,
  basedOnVersionLabel: null,
  status: 3,
  statusName: 'معتمد',
  createdAt: '2026-12-05',
  updatedAt: null,
  rowVersion: '',
  canEdit: false,
  canReview: false,
  isRegional: false,
  sourceBranchName: null,
  versions: [version(1, { designApprovalId: 8, designApprovalNumber: 'CDA-1' })],
};

/** مخطط مشروع فرع جغرافي: رفعه التنسيق كما ورد، فهو ونسخته معتمدان، ويبقى قابلاً للتصحيح */
const regional: StudyDrawing = {
  ...central,
  departmentName: 'التنسيق والارتباط',
  preparedByName: 'منسق',
  canEdit: true,
  isRegional: true,
  sourceBranchName: 'الشمالية',
  versions: [version(1)],
};

/** مخطط إنشائي مركزي قيد الإعداد يملك قسمه تعديله */
const structural: StudyDrawing = {
  ...central,
  id: 31,
  kind: 2,
  kindName: 'إنشائي',
  name: 'المخطط الإنشائي',
  drawingNumber: 'S-01',
  drawingDate: '2026-12-06T00:00:00',
  basedOnVersionId: 1,
  basedOnVersionLabel: 'Draft-1',
  status: 1,
  statusName: 'قيد الإعداد',
  canEdit: true,
  rowVersion: 'rv',
  versions: [],
};

/** مرفق واحد للمخطط (ما يلزم الإرسال للمراجعة) */
const file: StudyAttachment = {
  id: 1,
  ownerType: 8,
  ownerId: 31,
  attachmentTypeId: 2,
  attachmentTypeName: 'مخطط',
  fileName: 'S-01.pdf',
  contentType: 'application/pdf',
  size: 1024,
  previewable: true,
  uploadedByName: 'مهندس',
  uploadedAt: '2026-12-06',
  canDelete: true,
};

async function openDrawing(
  drawing: StudyDrawing,
  drawings: Record<string, unknown> = {},
  files: StudyAttachment[] = [],
) {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([{ path: 'studies/drawings/:id', component: StudyDrawingPage }]),
      { provide: StudyDrawingsService, useValue: { get: () => of(drawing), ...drawings } },
      { provide: ConfirmService, useValue: { ask: () => Promise.resolve(true) } },
      { provide: StudyProjectsService, useValue: { get: () => of({ id: 2, chain: null }) } },
      { provide: StudyDocumentsService, useValue: { activityLog: () => of([]) } },
      {
        provide: StudyAttachmentsService,
        useValue: { list: (ownerType: number) => of(ownerType === 8 ? files : []) },
      },
      { provide: StudyLookupsService, useValue: { lookup: () => of([]) } },
      { provide: AuthService, useValue: { hasPermission: () => true } },
      {
        provide: StudyAccess,
        useValue: {
          can: () => ({
            viewDrawings: true,
            createVersion: true,
            deleteVersion: true,
            deleteDrawing: true,
            createDesignApproval: true,
            viewActivityLog: false,
          }),
        },
      },
    ],
  });
  const harness = await RouterTestingHarness.create();
  await harness.navigateByUrl('/studies/drawings/30', StudyDrawingPage);
  const root = harness.routeNativeElement!;
  const headers = () => [...root.querySelectorAll('th')].map((t) => t.textContent!.trim());
  const buttons = () =>
    [...root.querySelectorAll('button')].map(
      (b) => (b.textContent ?? '').trim() || b.getAttribute('aria-label'),
    );
  return { harness, root, headers, buttons };
}

describe('StudyDrawingPage submit for review (2026-12-10)', () => {
  it('sends a draft non-architectural drawing to review without the edit dialog', async () => {
    const update = vi.fn((_id: number, body: { status: number }) =>
      of({ ...structural, status: body.status, statusName: 'بانتظار المراجعة', canEdit: true }),
    );
    const { harness, root, buttons } = await openDrawing(structural, { update }, [file]);
    harness.detectChanges();
    const button = [...root.querySelectorAll('button')].find(
      (b) => b.textContent!.trim() === 'إرسال للمراجعة',
    )!;
    expect(button.disabled).toBe(false);
    button.click();
    await harness.fixture.whenStable();
    expect(update).toHaveBeenCalledWith(
      31,
      expect.objectContaining({
        kind: 2,
        name: 'المخطط الإنشائي',
        drawingNumber: 'S-01',
        drawingDate: '2026-12-06',
        basedOnVersionId: 1,
        status: 2,
        rowVersion: 'rv',
      }),
    );
    harness.detectChanges();
    expect(buttons()).not.toContain('إرسال للمراجعة');
  });

  it('is disabled without attachments and never sends a drawing with no files', async () => {
    const update = vi.fn();
    const { harness, root } = await openDrawing(structural, { update });
    harness.detectChanges();
    const button = [...root.querySelectorAll('button')].find(
      (b) => b.textContent!.trim() === 'إرسال للمراجعة',
    )!;
    expect(button.disabled).toBe(true);
    expect(root.textContent).toContain('لا يُرسل للمراجعة دون مرفقات');
    // حتى لو استُدعي مباشرة: التحقق من الخادم يوقفه
    await (harness.routeDebugElement!.componentInstance as StudyDrawingPage).submitForReview();
    harness.detectChanges();
    expect(update).not.toHaveBeenCalled();
    expect(root.textContent).toContain('أرفق ملف المخطط أولاً');
  });

  it('is not offered for an architectural, regional or not-editable drawing', async () => {
    expect((await openDrawing(central)).buttons()).not.toContain('إرسال للمراجعة');
  });
});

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
