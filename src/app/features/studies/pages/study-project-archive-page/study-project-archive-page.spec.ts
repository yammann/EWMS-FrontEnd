import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of } from 'rxjs';
import { ConfirmService } from '@shared/ui/confirm.service';
import { ToastService } from '@shared/ui/toast.service';
import { StudyArchiveDrawings } from '../../components/archive-drawings';
import { StudyAccess } from '../../data-access/study-access';
import { StudyAttachmentsService } from '../../data-access/study-attachments.service';
import { StudyDocumentsService } from '../../data-access/study-documents.service';
import { StudyProjectsService } from '../../data-access/study-projects.service';
import { StudyArchiveDrawing, StudyAttachment, StudyProjectArchive } from '../../data-access/studies.models';
import { FilePrinter } from '../../utils/print-file';
import { StudyProjectArchivePage } from './study-project-archive-page';

const file = (over: Partial<StudyAttachment> = {}): StudyAttachment => ({
  id: 1, ownerType: 8, ownerId: 3, attachmentTypeId: 1, attachmentTypeName: 'لوحة مخطط', fileName: 'AR-01.pdf',
  contentType: 'application/pdf', size: 2048, previewable: true, uploadedByName: 'مهندس', uploadedAt: '2026-12-01T08:00:00', canDelete: false, ...over
});
const architectural: StudyArchiveDrawing = {
  id: 3, kind: 1, kindName: 'معماري', name: 'المسقط الأفقي', drawingNumber: 'AR-01', drawingDate: '2026-11-01', departmentName: 'التصميم',
  status: 3, statusName: 'معتمد', versionId: 9, versionLabel: 'Draft-2', versionStatus: 3, versionStatusName: 'معتمد',
  files: [file(), file({ id: 2, ownerType: 9, fileName: 'AR-01.dwg', contentType: 'application/acad', previewable: false })]
};
const waiting: StudyProjectArchive = {
  projectId: 7, code: 'ST-007', name: 'مدرسة', status: 1, statusName: 'جارٍ', qualityPhase: 4, qualityPhaseName: 'بانتظار الطباعة والأرشفة',
  track: 1, trackName: 'دورة كاملة (المركزية)', studyBranchName: 'المركزية', managerName: 'مدير المشروع',
  scheduleSubmittedAt: '2026-12-04T08:00:00', scheduleSubmittedByName: 'مخطط المشاريع', archivedAt: null, archivedByName: null,
  canConfirm: true, chain: null, drawings: [architectural]
};
const archived: StudyProjectArchive = {
  ...waiting, qualityPhase: 5, qualityPhaseName: 'طُبعت المخططات وأُرشفت', canConfirm: false,
  archivedAt: '2026-12-05T08:00:00', archivedByName: 'مكتب الطباعة'
};

async function openArchive(archive: StudyProjectArchive = waiting, access: Record<string, boolean> = { viewProjects: true }) {
  const service = { archive: vi.fn(() => of(archive)), confirmArchive: vi.fn(() => of(archived)) };
  const printer = { print: vi.fn(() => Promise.resolve()), release: vi.fn() };
  const attachments = { previewBlob: vi.fn(() => of(new Blob(['%PDF-1.7'], { type: 'application/pdf' }))), download: vi.fn(() => Promise.resolve('saved')) };
  TestBed.configureTestingModule({ providers: [
    provideRouter([{ path: 'studies/projects/:id/archive', component: StudyProjectArchivePage }]),
    { provide: StudyProjectsService, useValue: service }, { provide: StudyAccess, useValue: { can: () => access } },
    { provide: StudyDocumentsService, useValue: { responseNumberOf: () => of(null) } },
    { provide: StudyAttachmentsService, useValue: attachments }, { provide: FilePrinter, useValue: printer }
  ] });
  const harness = await RouterTestingHarness.create();
  const page = await harness.navigateByUrl('/studies/projects/7/archive', StudyProjectArchivePage);
  const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
  const list = () => harness.routeDebugElement!.query(By.directive(StudyArchiveDrawings)).componentInstance as StudyArchiveDrawings;
  const buttons = (label: string) => [...harness.routeNativeElement!.querySelectorAll('button')].filter(b => b.textContent!.includes(label));
  return { harness, page, service, printer, attachments, navigate, list, buttons, confirm: TestBed.inject(ConfirmService), toasts: TestBed.inject(ToastService).toasts };
}

describe('StudyProjectArchivePage', () => {
  it('lists every drawing with print for PDF/images and download for the rest', async () => {
    const { harness, buttons } = await openArchive();
    const text = harness.routeNativeElement!.textContent!;
    expect(text).toContain('المسقط الأفقي');
    expect(text).toContain('النسخة المطبوعة');
    expect(text).toContain('Draft-2');
    expect(text).toContain('ملف النسخة Draft-2');
    expect(text).toContain('مخطط المشاريع');
    expect(buttons('طباعة').filter(b => !b.textContent!.includes('الأرشفة'))).toHaveLength(1);
    expect(buttons('تنزيل')).toHaveLength(2);
    // لا رفع ولا حذف في هذه الصفحة
    expect(buttons('حذف')).toHaveLength(0);
    expect(buttons('تمّت الطباعة والأرشفة').length).toBeGreaterThan(0);
  });

  it('confirms, then goes straight to the handover page', async () => {
    const { page, service, confirm, navigate, toasts } = await openArchive();
    const decision = page.confirmArchive(waiting);
    expect(confirm.current()?.message).toContain('إدارة المشاريع ثم رئيس الفرع');
    confirm.answer(true);
    await decision;
    expect(service.confirmArchive).toHaveBeenCalledWith(7);
    expect(page.archive()?.qualityPhase).toBe(5);
    expect(navigate).toHaveBeenCalledWith(['/studies/projects', 7, 'handover']);
    expect(toasts()).toMatchObject([{ type: 'success', action: 'send' }]);
  });

  it('names the three regional signers in the confirmation', async () => {
    const { page, confirm } = await openArchive({ ...waiting, track: 2 });
    const decision = page.confirmArchive({ ...waiting, track: 2 });
    expect(confirm.current()?.message).toContain('التنسيق والارتباط ثم إدارة المشاريع ثم رئيس الفرع');
    confirm.answer(false);
    await decision;
  });

  it('stays on the updated page for a print office without project view', async () => {
    const { harness, page, confirm, navigate } = await openArchive(waiting, { viewProjects: false });
    const decision = page.confirmArchive(waiting);
    confirm.answer(true);
    await decision;
    harness.detectChanges();
    expect(navigate).not.toHaveBeenCalled();
    expect(harness.routeNativeElement!.textContent).toContain('طُبعت المخططات وأُرشفت');
    expect(harness.routeNativeElement!.textContent).toContain('مكتب الطباعة');
  });

  it('is read-only before the execution schedule is confirmed', async () => {
    const { harness, buttons } = await openArchive({ ...waiting, qualityPhase: 3, qualityPhaseName: 'بانتظار مخطط التنفيذ الزمني', canConfirm: false });
    expect(harness.routeNativeElement!.textContent).toContain('لم يُؤكَّد مخطط التنفيذ الزمني بعد');
    expect(buttons('تمّت الطباعة والأرشفة')).toHaveLength(0);
  });

  it('prints a PDF from the browser and marks it as sent to print', async () => {
    const { harness, list, attachments, printer } = await openArchive();
    await list().print(architectural.files[0]);
    harness.detectChanges();
    expect(attachments.previewBlob).toHaveBeenCalledWith(1);
    expect(printer.print).toHaveBeenCalledTimes(1);
    expect(harness.routeNativeElement!.textContent).toContain('أُرسل للطباعة 1 من 1');
  });

  it('falls back to the preview when the browser refuses to print', async () => {
    const { list, printer, toasts } = await openArchive();
    printer.print.mockRejectedValueOnce(new Error('blocked'));
    await list().print(architectural.files[0]);
    expect(list().viewing()?.id).toBe(1);
    expect(list().printed().size).toBe(0);
    expect(toasts()).toMatchObject([{ type: 'info' }]);
  });
});
