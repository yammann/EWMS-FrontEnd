import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of } from 'rxjs';
import { ConfirmService } from '@shared/ui/confirm.service';
import { ToastService } from '@shared/ui/toast.service';
import { StudyArchiveDrawings } from '../../components/drawings/archive-drawings';
import { StudyAccess } from '../../data-access/study-access';
import { StudyAttachmentsService } from '../../data-access/study-attachments.service';
import { StudyDocumentsService } from '../../data-access/study-documents.service';
import { StudyDrawingsService } from '../../data-access/study-drawings.service';
import { StudyProjectsService } from '../../data-access/study-projects.service';
import {
  StudyArchiveDrawing,
  StudyAttachment,
  StudyProjectArchive,
} from '../../data-access/studies.models';
import { FilePrinter } from '../../utils/print-file';
import { StudyProjectArchivePage } from './study-project-archive-page';

const file = (over: Partial<StudyAttachment> = {}): StudyAttachment => ({
  id: 1,
  ownerType: 8,
  ownerId: 3,
  attachmentTypeId: 1,
  attachmentTypeName: 'لوحة مخطط',
  fileName: 'AR-01.pdf',
  contentType: 'application/pdf',
  size: 2048,
  previewable: true,
  uploadedByName: 'مهندس',
  uploadedAt: '2026-12-01T08:00:00',
  canDelete: false,
  ...over,
});
const architectural: StudyArchiveDrawing = {
  id: 3,
  kind: 1,
  kindName: 'معماري',
  name: 'المسقط الأفقي',
  drawingNumber: 'AR-01',
  drawingDate: '2026-11-01',
  departmentName: 'التصميم',
  status: 3,
  statusName: 'معتمد',
  versionId: 9,
  versionLabel: 'Draft-2',
  versionStatus: 3,
  versionStatusName: 'معتمد',
  files: [
    file(),
    file({
      id: 2,
      ownerType: 9,
      fileName: 'AR-01.dwg',
      contentType: 'application/acad',
      previewable: false,
    }),
  ],
};
const waiting: StudyProjectArchive = {
  projectId: 7,
  code: 'ST-007',
  name: 'مدرسة',
  status: 1,
  statusName: 'جارٍ',
  qualityPhase: 4,
  qualityPhaseName: 'بانتظار الطباعة والأرشفة',
  track: 1,
  trackName: 'دورة كاملة (المركزية)',
  studyBranchName: 'المركزية',
  managerName: 'منسق المشروع',
  scheduleSubmittedAt: '2026-12-04T08:00:00',
  scheduleSubmittedByName: 'مخطط المشاريع',
  scheduleApprovedAt: '2026-12-04T10:00:00',
  scheduleApprovedByName: 'رئيس الفرع',
  archivedAt: null,
  archivedByName: null,
  canConfirm: true,
  chain: null,
  drawings: [architectural],
};
const archived: StudyProjectArchive = {
  ...waiting,
  qualityPhase: 5,
  qualityPhaseName: 'طُبعت المخططات وأُرشفت',
  canConfirm: false,
  archivedAt: '2026-12-05T08:00:00',
  archivedByName: 'مكتب الطباعة',
};

const zipLink = {
  url: '/api/StudyDownloads/DrawingsZip?token=t',
  expiresAt: '2026-12-10T08:02:00Z',
  fileName: 'ST-007.zip',
  fileCount: 3,
  totalSize: 3 * 1024 ** 3,
};

async function openArchive(
  archive: StudyProjectArchive = waiting,
  access: Record<string, boolean> = { viewProjects: true },
) {
  const service = {
    archive: vi.fn(() => of(archive)),
    confirmArchive: vi.fn(() => of(archived)),
    qualityReportBlob: vi.fn(() => of(new Blob(['%PDF-1.7'], { type: 'application/pdf' }))),
  };
  const drawings = { zipLink: vi.fn(() => of(zipLink)) };
  const printer = { print: vi.fn(() => Promise.resolve()), release: vi.fn() };
  const attachments = {
    previewBlob: vi.fn(() => of(new Blob(['%PDF-1.7'], { type: 'application/pdf' }))),
    download: vi.fn(() => Promise.resolve('saved')),
  };
  TestBed.configureTestingModule({
    providers: [
      provideRouter([{ path: 'studies/projects/:id/archive', component: StudyProjectArchivePage }]),
      { provide: StudyProjectsService, useValue: service },
      { provide: StudyAccess, useValue: { can: () => access } },
      { provide: StudyDocumentsService, useValue: { responseNumberOf: () => of(null) } },
      { provide: StudyAttachmentsService, useValue: attachments },
      { provide: FilePrinter, useValue: printer },
      { provide: StudyDrawingsService, useValue: drawings },
    ],
  });
  const harness = await RouterTestingHarness.create();
  const page = await harness.navigateByUrl('/studies/projects/7/archive', StudyProjectArchivePage);
  const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
  const list = () =>
    harness.routeDebugElement!.query(By.directive(StudyArchiveDrawings))
      .componentInstance as StudyArchiveDrawings;
  const buttons = (label: string) =>
    [...harness.routeNativeElement!.querySelectorAll('button')].filter((b) =>
      b.textContent!.includes(label),
    );
  return {
    harness,
    page,
    service,
    drawings,
    printer,
    attachments,
    navigate,
    list,
    buttons,
    confirm: TestBed.inject(ConfirmService),
    toasts: TestBed.inject(ToastService).toasts,
  };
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
    expect(buttons('طباعة').filter((b) => !b.textContent!.includes('الأرشفة'))).toHaveLength(1);
    expect(buttons('تنزيل').filter((b) => !b.textContent!.includes('ZIP'))).toHaveLength(2);
    // لا رفع ولا حذف في هذه الصفحة
    expect(buttons('حذف')).toHaveLength(0);
    expect(buttons('تمّت الطباعة والأرشفة').length).toBeGreaterThan(0);
    expect(text).toContain('اعتُمد الجدول الزمني لتنفيذ المشروع بكامل تواقيعه');
  });

  it('confirms and stays on the page: the handover now waits for the diwan or coordination (2026-12-10)', async () => {
    const { harness, page, service, confirm, navigate, toasts } = await openArchive();
    const decision = page.confirmArchive(waiting);
    expect(confirm.current()?.message).toContain('الديوان أو التنسيق والارتباط');
    confirm.answer(true);
    await decision;
    harness.detectChanges();
    expect(service.confirmArchive).toHaveBeenCalledWith(7);
    expect(page.archive()?.qualityPhase).toBe(5);
    expect(navigate).not.toHaveBeenCalled();
    expect(toasts()).toMatchObject([{ type: 'success', action: 'send' }]);
    expect(harness.routeNativeElement!.textContent).toContain(
      'بانتظار تأكيد التسليم من الديوان أو التنسيق والارتباط',
    );
  });

  it('is the print record of the first version once the project is reopened (V2)', async () => {
    const { harness } = await openArchive({
      ...archived,
      qualityPhase: 1,
      qualityPhaseName: 'عمل الأقسام',
      chain: {
        requestId: 1,
        requestNumber: 'REQ-1',
        requestStatus: 3,
        projectId: 7,
        projectCode: 'ST-007',
        projectStatus: 1,
        projectVersion: 2,
        projectQualityPhase: 1,
      } as StudyProjectArchive['chain'],
    });
    const text = harness.routeNativeElement!.textContent!;
    expect(text).toContain('طُبعت مخططات الإصدار الأول وأُرشفت — مكتب الطباعة');
    expect(text).toContain('إصدار V2');
    expect(text).not.toContain('لم يُؤكَّد الجدول الزمني');
  });

  it('waits for the schedule signatures before printing', async () => {
    const { harness, buttons } = await openArchive({
      ...waiting,
      scheduleApprovedAt: null,
      scheduleApprovedByName: null,
      canConfirm: false,
      track: 2,
    });
    const text = harness.routeNativeElement!.textContent!;
    expect(text).toContain('بانتظار اعتماد الجدول الزمني لتنفيذ المشروع');
    expect(text).toContain('ضبط الجودة ثم التنسيق والارتباط ثم إدارة المشاريع ثم رئيس الفرع');
    expect(buttons('تمّت الطباعة والأرشفة')).toHaveLength(0);
  });

  it('downloads every drawing as one ZIP through a short-lived link, not through HttpClient', async () => {
    const { buttons, drawings, toasts } = await openArchive();
    const clicked: string[] = [];
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      clicked.push(this.getAttribute('href')!);
    });
    buttons('تنزيل كل المخططات (ZIP)')[0].click();
    expect(drawings.zipLink).toHaveBeenCalledWith(7, null);
    expect(clicked).toEqual([zipLink.url]);
    expect(toasts()[0].message).toContain('3 ملفاً بحجم 3.0 GB');
    click.mockRestore();
  });

  it('stays on the updated page for a print office without project view', async () => {
    const { harness, page, confirm, navigate } = await openArchive(waiting, {
      viewProjects: false,
    });
    const decision = page.confirmArchive(waiting);
    confirm.answer(true);
    await decision;
    harness.detectChanges();
    expect(navigate).not.toHaveBeenCalled();
    expect(harness.routeNativeElement!.textContent).toContain('طُبعت المخططات وأُرشفت');
    expect(harness.routeNativeElement!.textContent).toContain('مكتب الطباعة');
  });

  it('is read-only before the execution schedule is confirmed', async () => {
    const { harness, buttons } = await openArchive({
      ...waiting,
      qualityPhase: 3,
      qualityPhaseName: 'بانتظار الجدول الزمني لتنفيذ المشروع',
      canConfirm: false,
    });
    expect(harness.routeNativeElement!.textContent).toContain(
      'لم يُؤكَّد الجدول الزمني لتنفيذ المشروع بعد',
    );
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

describe('StudyProjectArchivePage quality report', () => {
  const report = {
    id: 44,
    referredAt: '2026-12-03T08:00:00Z',
    isCurrent: true,
    fileName: 'تقرير ضبط الجودة.pdf',
    contentType: 'application/pdf',
    size: 4096,
    uploadedByName: 'مهندس الجودة',
    uploadedAt: '2026-12-03T09:00:00Z',
  };

  it('shows the approved report above the drawings and prints it from the browser', async () => {
    const { harness, buttons, service, printer } = await openArchive({
      ...waiting,
      qualityReport: report,
      qualityApprovedAt: '2026-12-03T10:00:00Z',
      qualityApprovedByName: 'رئيس الجودة',
    });
    const text = harness.routeNativeElement!.textContent!;
    expect(text).toContain('تقرير ضبط الجودة.pdf');
    expect(text).toContain('رئيس الجودة');
    const card = harness.routeNativeElement!.querySelector('.quality-report')!;
    const print = [...card.querySelectorAll('button')].find((b) =>
      b.textContent!.includes('طباعة'),
    )!;
    print.click();
    await harness.fixture.whenStable();
    expect(service.qualityReportBlob).toHaveBeenCalledWith(44);
    expect(printer.print).toHaveBeenCalled();
    expect(buttons('طباعة').length).toBeGreaterThan(1);
  });

  it('explains projects that predate the mandatory report', async () => {
    const { harness } = await openArchive({ ...waiting, qualityReport: null });
    expect(harness.routeNativeElement!.textContent).toContain(
      'لا تقرير جودة لهذا المشروع (سبق التقرير الإلزامي)',
    );
  });
});
