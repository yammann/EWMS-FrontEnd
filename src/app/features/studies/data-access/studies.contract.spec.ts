import { TestBed } from '@angular/core/testing';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { apiErrorInterceptor } from '@core/interceptors/api-error.interceptor';
import { query } from '@core/http/query';
import { StudyApprovalsService } from './study-approvals.service';
import { StudyAttachmentsService } from './study-attachments.service';
import { StudyDocumentsService } from './study-documents.service';
import { StudyDiwanService } from './study-diwan.service';
import { StudyDrawingsService } from './study-drawings.service';
import { StudyLookupsService } from './study-lookups.service';
import { StudyPrintService } from './study-print.service';
import { StudyProjectsService } from './study-projects.service';

/** المسارات والأجسام كما في docs/CENTRAL_STUDIES_API.md وcontrollers الدراسات في الباكاند */
describe('Central studies API contract', () => {
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([apiErrorInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('keeps zero and drops empty query values', () => {
    expect(query({ linkedDocument: 0, search: '', branchId: null, kind: undefined, page: 2 })).toBe(
      '?linkedDocument=0&page=2',
    );
    expect(query({})).toBe('');
  });

  it('reads and manages the lookups on their own routes (stage types are gone)', () => {
    const service = TestBed.inject(StudyLookupsService);
    expect('stageTypes' in service).toBe(false);

    service.employees({ departmentId: 6 }).subscribe();
    http.expectOne('/api/StudyLookups/Employees?departmentId=6').flush([]);
    service.employees().subscribe();
    http.expectOne('/api/StudyLookups/Employees').flush([]);

    service.lookup('attachmentTypes').subscribe();
    http.expectOne('/api/StudyLookups/AttachmentTypes/GetAll').flush([]);
    service.createLookup('disciplines', { name: 'كهرباء', isActive: true }).subscribe();
    expect(http.expectOne('/api/StudyLookups/Disciplines/Create').request.method).toBe('POST');
    service.deleteLookup('disciplines', 4).subscribe();
    expect(http.expectOne('/api/StudyLookups/Disciplines/Delete/4').request.method).toBe('DELETE');
  });

  it('uses one route shape for the four documents', () => {
    const service = TestBed.inject(StudyDocumentsService);
    service.list('requests', { status: 2, search: 'وزارة', page: 1, pageSize: 20 }).subscribe();
    http
      .expectOne(
        (r) =>
          r.url ===
          '/api/StudyRequests/GetAll?status=2&search=%D9%88%D8%B2%D8%A7%D8%B1%D8%A9&page=1&pageSize=20',
      )
      .flush({ items: [], totalCount: 0, page: 1, pageSize: 20, totalPages: 0 });

    service.get('startOrders', 7).subscribe();
    http.expectOne('/api/StudyStartOrders/Get/7').flush({});

    service.submit('assignments', 5).subscribe();
    const submit = http.expectOne('/api/StudyAssignments/Submit/5');
    expect(submit.request.method).toBe('PUT');
    submit.flush({});

    service.cancel('responses', 9, '  تكرار الطلب ').subscribe();
    const cancel = http.expectOne('/api/StudyResponses/Cancel/9');
    expect(cancel.request.method).toBe('PUT');
    expect(cancel.request.body).toEqual({ reason: 'تكرار الطلب' });
    cancel.flush({});

    service.activityLog(1).subscribe();
    http
      .expectOne('/api/StudyActivityLogs/ByRequest/1?page=1&pageSize=100')
      .flush({ items: [], totalCount: 0, page: 1, pageSize: 100, totalPages: 0 });
  });

  it('sends signature decisions with a trimmed note or null', () => {
    const service = TestBed.inject(StudyApprovalsService);
    service.pending().subscribe();
    http.expectOne('/api/StudyApprovals/Pending').flush([]);

    service.decide(12, { decision: 2, note: '   ' }).subscribe();
    const approve = http.expectOne('/api/StudyApprovals/Decide/12');
    expect(approve.request.body).toEqual({ decision: 2, note: null });
    approve.flush({});

    service.decide(13, { decision: 4, note: ' ناقص ' }).subscribe();
    expect(http.expectOne('/api/StudyApprovals/Decide/13').request.body).toEqual({
      decision: 4,
      note: 'ناقص',
    });
  });

  it('maps project, team, stage and task routes', () => {
    const service = TestBed.inject(StudyProjectsService);
    service.reactivate(2).subscribe((project) => {
      expect(project.status).toBe(1);
      expect(project.canReactivate).toBe(false);
    });
    const reactivate = http.expectOne('/api/StudyProjects/Reactivate/2');
    expect(reactivate.request.method).toBe('PUT');
    reactivate.flush({ id: 2, status: 1, canReactivate: false });

    service.addMember(4, 21, ' مهندس ').subscribe();
    const member = http.expectOne('/api/StudyProjects/Members/4');
    expect(member.request.method).toBe('POST');
    expect(member.request.body).toEqual({ userId: 21, roleTitle: 'مهندس' });
    member.flush({});
    service.removeMember(4, 21).subscribe();
    expect(http.expectOne('/api/StudyProjects/Members/4/21').request.method).toBe('DELETE');

    service.reorderStages(2, [5, 3, 4]).subscribe();
    expect(http.expectOne('/api/StudyStages/Reorder/2').request.body).toEqual({
      stageIds: [5, 3, 4],
    });
    // إعادة فتح المسلَّم كإصدار جديد، وتعديل النهاية بسبب للمشروع والمرحلة والمهمة (2026-12-20)
    service.reopen(2, { reason: 'ملاحظات الجهة', plannedEndDate: '2027-02-01' }).subscribe();
    const reopen = http.expectOne('/api/StudyProjects/Reopen/2');
    expect([reopen.request.method, reopen.request.body]).toEqual([
      'PUT',
      { reason: 'ملاحظات الجهة', plannedEndDate: '2027-02-01' },
    ]);
    const endDate = { endDate: '2027-03-01', reason: 'تأخر المسح', rowVersion: 'AA==' };
    service.changeProjectEndDate(2, endDate).subscribe();
    service.changeStageEndDate(5, endDate).subscribe();
    service.changeTaskEndDate(9, endDate).subscribe();
    for (const url of ['StudyProjects/EndDate/2', 'StudyStages/EndDate/5', 'StudyTasks/EndDate/9'])
      expect(http.expectOne(`/api/${url}`).request.body).toEqual(endDate);
    service.closeStage(5).subscribe();
    expect(http.expectOne('/api/StudyStages/Close/5').request.method).toBe('PUT');
    // خطوة ضبط الجودة: الإحالة والاعتماد والإعادة بسبب، وقائمة عمل قسم الجودة
    service.referToQuality(2).subscribe();
    expect(http.expectOne('/api/StudyProjects/ReferToQuality/2').request.method).toBe('PUT');
    service.approveQuality(2).subscribe();
    expect(http.expectOne('/api/StudyProjects/QualityApprove/2').request.method).toBe('PUT');
    service.returnFromQuality(2, '  نقص في الكميات ').subscribe();
    expect(http.expectOne('/api/StudyProjects/QualityReturn/2').request.body).toEqual({
      reason: 'نقص في الكميات',
    });
    // توقيع رئيس الفرع على اعتماد الجودة (2026-12-12): الموافقة بلا جسم، والإعادة بسبب
    service.approveQualityAsBranchHead(2).subscribe();
    const branchHeadApprove = http.expectOne('/api/StudyProjects/QualityBranchHead/2/Approve');
    expect(branchHeadApprove.request.method).toBe('PUT');
    service.returnQualityAsBranchHead(2, ' التقرير ناقص  ').subscribe();
    const branchHeadReturn = http.expectOne('/api/StudyProjects/QualityBranchHead/2/Return');
    expect([branchHeadReturn.request.method, branchHeadReturn.request.body]).toEqual([
      'PUT',
      { reason: 'التقرير ناقص' },
    ]);
    service.list({ qualityPhase: 2 }).subscribe();
    http
      .expectOne('/api/StudyProjects/GetAll?qualityPhase=2')
      .flush({ items: [], totalCount: 0, page: 1, pageSize: 20 });
    // الجدول الزمني لتنفيذ المشروع بعد الجودة: رفع كل ملف بنوعه في الاستعلام (ملف واحد باسم file)، ثم التأكيد والعرض التفاعلي ومعاينة PDF
    const pdf = new File(['%PDF-1.7'], 'مخطط.pdf', { type: 'application/pdf' });
    service.uploadSchedule(2, 1, pdf).subscribe();
    const upload = http.expectOne('/api/StudyProjects/Schedule/2/Upload?kind=1');
    expect(upload.request.method).toBe('POST');
    expect(upload.request.reportProgress).toBe(true);
    expect((upload.request.body as FormData).get('file')).toBeInstanceOf(File);
    service.submitSchedule(2).subscribe();
    expect(http.expectOne('/api/StudyProjects/Schedule/2/Submit').request.method).toBe('PUT');
    service.scheduleTimeline(2).subscribe();
    expect(http.expectOne('/api/StudyProjects/Schedule/2/Timeline').request.method).toBe('GET');
    service.schedulePdf(2).subscribe();
    expect(http.expectOne('/api/StudyProjects/Schedule/2/File?kind=1').request.responseType).toBe(
      'blob',
    );
    // الطباعة والأرشفة ثم التسليم (2026-12-05): طلب اعتماد الإنجاز حُذف من الخادم
    expect('requestCompletion' in service).toBe(false);
    service.archive(2).subscribe();
    expect(http.expectOne('/api/StudyProjects/Archive/2').request.method).toBe('GET');
    service.confirmArchive(2).subscribe();
    const confirm = http.expectOne('/api/StudyProjects/Archive/2/Confirm');
    expect(confirm.request.method).toBe('PUT');
    expect(confirm.request.body).toEqual({});
    // مرحلة العمل باسم يكتبه القسم (لا stageTypeId)
    service.createStage({ projectId: 2, name: 'التصميم المعماري', weight: 20 }).subscribe();
    expect(http.expectOne('/api/StudyStages/Create').request.body).toEqual({
      projectId: 2,
      name: 'التصميم المعماري',
      weight: 20,
    });

    let result: { total: number; truncated: boolean; tasks: unknown[] } | undefined;
    service.projectTasks(2).subscribe((r) => (result = r));
    http
      .expectOne('/api/StudyTasks/ByProject/2')
      .flush([], { headers: { 'X-Total-Count': '2500', 'X-Truncated': 'true' } });
    expect(result).toEqual({ tasks: [], total: 2500, truncated: true });
    service.projectTasks(2).subscribe((r) => (result = r));
    http.expectOne('/api/StudyTasks/ByProject/2').flush([{ id: 1 }]);
    expect(result).toEqual({ tasks: [{ id: 1 }], total: 1, truncated: false });
    service.myTasks(false, 2, 10).subscribe();
    http
      .expectOne('/api/StudyTasks/My?openOnly=false&page=2&pageSize=10')
      .flush({ items: [], totalCount: 0, page: 2, pageSize: 10, totalPages: 0 });
    service.updateProgress(8, { progress: 40, status: 2 }).subscribe();
    expect(http.expectOne('/api/StudyTasks/Progress/8').request.body).toEqual({
      progress: 40,
      status: 2,
    });
  });

  it('lists, uploads (ids in the query, one file field) and deletes attachments', () => {
    const service = TestBed.inject(StudyAttachmentsService);
    service.list(3, 12).subscribe();
    http.expectOne('/api/StudyAttachments/ByOwner?ownerType=3&ownerId=12').flush([]);

    const file = new File(['x'], 'plan.pdf', { type: 'application/pdf' });
    service.upload(2, 5, 4, file).subscribe();
    const upload = http.expectOne(
      '/api/StudyAttachments/Upload?ownerType=2&ownerId=5&attachmentTypeId=4',
    );
    expect(upload.request.method).toBe('POST');
    expect(upload.request.reportProgress).toBe(true);
    const form = upload.request.body as FormData;
    expect(Array.from(form.keys())).toEqual(['file']);
    expect((form.get('file') as File).name).toBe('plan.pdf');
    upload.flush({});

    service.previewBlob(7).subscribe();
    expect(http.expectOne('/api/StudyAttachments/Get/7').request.responseType).toBe('blob');
    service.remove(7).subscribe();
    expect(http.expectOne('/api/StudyAttachments/Delete/7').request.method).toBe('DELETE');
  });

  it('drives the Diwan transaction through its own routes, without a decision from the clerk', () => {
    const diwan = TestBed.inject(StudyDiwanService);
    diwan.list({ diwanStage: 5, search: '', page: 1 }).subscribe();
    http.expectOne('/api/StudyDiwanTransactions/GetAll?diwanStage=5&page=1').flush({ items: [] });

    const body = { responseId: 3, dispatchNumber: '7', dispatchDate: '2026-11-29' };
    diwan.create(body).subscribe();
    const create = http.expectOne('/api/StudyDiwanTransactions/Create');
    expect(create.request.body).toEqual(body);
    create.flush({});
    diwan.submit(4).subscribe();
    http.expectOne('/api/StudyDiwanTransactions/Submit/4').flush({});

    diwan.refer(4, 2, ' سبب ', 'v1').subscribe();
    const refer = http.expectOne('/api/StudyDiwanTransactions/Refer/4');
    expect(refer.request.method).toBe('PUT');
    expect(refer.request.body).toEqual({ centralDecision: 2, note: 'سبب', rowVersion: 'v1' });
    refer.flush({});
    diwan.returnToDiwan(4, ' ناقص ', 'v2').subscribe();
    const back = http.expectOne('/api/StudyDiwanTransactions/Return/4');
    expect(back.request.body).toEqual({ reason: 'ناقص', rowVersion: 'v2' });
    back.flush({});
    diwan.requestRevision(4, 1, ' المدة ', 'v3').subscribe();
    const revision = http.expectOne('/api/StudyDiwanTransactions/RequestRevision/4');
    expect(revision.request.body).toEqual({ kind: 1, reason: 'المدة', rowVersion: 'v3' });
    revision.flush({});
  });

  it('saves the planning part of a response on its own route and reads print data per document type', () => {
    TestBed.inject(StudyDocumentsService)
      .updateResponsePlanning(3, {
        requiredDays: 20,
        staffEstimates: [],
        logisticItems: [],
        rowVersion: 'AAA=',
      })
      .subscribe();
    const put = http.expectOne('/api/StudyResponses/UpdatePlanning/3');
    expect(put.request.method).toBe('PUT');
    expect(put.request.body).toEqual({
      requiredDays: 20,
      staffEstimates: [],
      logisticItems: [],
      rowVersion: 'AAA=',
    });
    put.flush({});

    const print = TestBed.inject(StudyPrintService);
    print.get('start-orders', 4).subscribe();
    http.expectOne('/api/StudyPrint/StartOrder/4').flush({});
    print.get('design-approvals', 2).subscribe();
    http.expectOne('/api/StudyPrint/DesignApproval/2').flush({});
  });

  const page = (items: { id: number }[], p: number, totalPages: number) => ({
    items,
    totalCount: items.length,
    page: p,
    pageSize: 100,
    totalPages,
  });

  it('reads the whole study log by its root request, page by page', () => {
    let rows: { id: number }[] = [];
    TestBed.inject(StudyDocumentsService)
      .activityLog(4)
      .subscribe((r) => (rows = r as unknown as { id: number }[]));
    http
      .expectOne('/api/StudyActivityLogs/ByRequest/4?page=1&pageSize=100')
      .flush(page([{ id: 3 }, { id: 2 }], 1, 2));
    http
      .expectOne('/api/StudyActivityLogs/ByRequest/4?page=2&pageSize=100')
      .flush(page([{ id: 1 }], 2, 2));
    expect(rows.map((r) => r.id)).toEqual([3, 2, 1]);

    TestBed.inject(StudyProjectsService).activityLog(2).subscribe();
    http.expectOne('/api/StudyProjects/ActivityLog/2?page=1&pageSize=100').flush(page([], 1, 0));
  });

  it('stops collecting log pages at the cap', () => {
    TestBed.inject(StudyProjectsService).activityLog(9).subscribe();
    for (let p = 1; p <= 10; p++)
      http
        .expectOne(`/api/StudyProjects/ActivityLog/9?page=${p}&pageSize=100`)
        .flush(page([{ id: p }], p, 50));
    http.expectNone((r) => r.url.includes('ActivityLog/9?page=11'));
  });

  it('maps drawings, architectural versions and design approvals', () => {
    const service = TestBed.inject(StudyDrawingsService);
    service.byProject(3, 1).subscribe();
    http.expectOne('/api/StudyDrawings/ByProject/3?kind=1').flush([]);
    service.byProject(3).subscribe();
    http.expectOne('/api/StudyDrawings/ByProject/3').flush([]);
    service.createVersion(6, { versionDate: '2026-11-07' }).subscribe();
    expect(http.expectOne('/api/StudyDrawings/Versions/6').request.method).toBe('POST');
    service.review(6, { approve: false, note: ' أعد الحسابات ' }).subscribe();
    expect(http.expectOne('/api/StudyDrawings/Review/6').request.body).toEqual({
      approve: false,
      note: 'أعد الحسابات',
    });
    service.createDesignApproval({ versionId: 2, cdaDate: '2026-11-07' }).subscribe();
    expect(http.expectOne('/api/StudyDesignApprovals/Create').request.method).toBe('POST');
  });
});
